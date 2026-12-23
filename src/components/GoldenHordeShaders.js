import * as THREE from 'three';

/**
 * Seamless Atmospheric Sky Dome Shader:
 * Blends zenith color smoothly into the exact scene.fog.color at the horizon
 * so distant dunes and river never show a hard cut-off edge.
 */
export function createSkyDomeMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x2a3545) },
      uHorizonColor: { value: new THREE.Color(0xb5a898) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        float t = pow(h, 0.55);
        vec3 col = mix(uHorizonColor, uZenithColor, t);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * Custom GLSL Volga River Shader:
 * - Dual-octave flowing waves
 * - Fresnel sky reflection (Golden Hour sunset <-> Moonlit night)
 * - Shoreline foam & solar specular sparkle
 */
export function createVolgaWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uSunDir: { value: new THREE.Vector3(36, 15, -18).normalize() },
      uFogColor: { value: new THREE.Color(0xb5a898) },
      uFogDensity: { value: 0.0095 },
      uBoats: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNightMix;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec4 uBoats[3];

      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 flow1 = vWorldPos.xz * vec2(2.4,8.0) + vec2(0.0, -uTime * 0.45);
        vec2 flow2 = vWorldPos.xz * vec2(5.5,14.0) + vec2(uTime * 0.12, -uTime * 0.72);

        float n1 = noise(flow1);
        float n2 = noise(flow2);
        float wave = (n1 * 0.6 + n2 * 0.4);

        // Perturbed normal for crisp sun/moon glints
        float nx = (noise(flow1 + vec2(0.08, 0.0)) - n1) * 2.8;
        float nz = (noise(flow2 + vec2(0.0, 0.08)) - n2) * 2.8;
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Fresnel reflection
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);

        // Deep river water vs sunlit sky reflection
        vec3 dayDeep = vec3(0.013, 0.066, 0.075);
        vec3 dayShallow = vec3(0.065, 0.125, 0.085);
        vec3 daySky = vec3(0.41, 0.48, 0.51);

        vec3 nightDeep = vec3(0.02, 0.06, 0.11);
        vec3 nightShallow = vec3(0.04, 0.12, 0.19);
        vec3 nightSky = vec3(0.16, 0.24, 0.40);

        vec3 deepCol = mix(dayDeep, nightDeep, uNightMix);
        vec3 shallowCol = mix(dayShallow, nightShallow, uNightMix);
        vec3 skyCol = mix(daySky, nightSky, uNightMix);

        // UV.y measures the distance across the river.
        float edgeDist = abs(vUv.y - 0.5) * 2.0;
        float shore = smoothstep(0.62, 0.96, edgeDist);
        vec3 baseWater = mix(deepCol, shallowCol, shore * 0.75 + wave * 0.2);

        vec3 col = mix(baseWater, skyCol, clamp(fresnel * 0.42, 0.0, 0.85));

        // Solar / Lunar specular sparkle
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        vec3 specCol = mix(vec3(1.0, 0.84, 0.52), vec3(0.65, 0.78, 1.0), uNightMix);
        col += specCol * spec * 0.68;

        // Broken ripples along the banks and foam trailing behind each hull.
        float foam = smoothstep(0.88, 0.99, edgeDist) * smoothstep(0.30, 0.83, wave) * 0.22;
        for (int i = 0; i < 3; i++) {
          vec2 heading = uBoats[i].zw;
          vec2 offset = vWorldPos.xz - uBoats[i].xy;
          float behind = -dot(offset, heading);
          float across = abs(dot(offset, vec2(-heading.y, heading.x)));
          float trail = smoothstep(0.65, 1.8, behind) * (1.0 - smoothstep(3.3, 8.0, behind));
          float crest = 1.0 - smoothstep(0.02, 0.20, abs(across - behind * 0.29));
          float propWash = (1.0 - smoothstep(0.04, 0.37, across)) * (1.0 - smoothstep(1.8, 5.0, behind));
          foam += trail * (crest * 0.42 + propWash * 0.22) * (0.38 + wave * 0.62);
        }
        col = mix(col, vec3(0.78, 0.81, 0.73) * mix(1.0, 0.38, uNightMix), clamp(foam, 0.0, 0.65));

        float fogDistance = length(cameraPosition - vWorldPos);
        float fogAmount = 1.0 - exp(-uFogDensity * uFogDensity * fogDistance * fogDistance);
        col = mix(col, uFogColor, clamp(fogAmount, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * Single-pass Cinematic Post-Processing Shader:
 * - Subtle Tilt-Shift Depth of Field (sharp center, soft top/bottom edges)
 * - Amber-Teal Color Grading (LUT feel)
 * - Optical Vignette + Micro-Grain
 */
export const CinematicPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uNightMix: { value: 0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uNightMix;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      // Tilt-Shift radial/vertical blur amount (0 in center, subtle at top/bottom edges)
      float distFromCenter = abs(vUv.y - 0.5) * 2.0;
      float blurAmt = smoothstep(0.45, 1.0, distFromCenter) * 1.65;
      vec2 texel = (1.0 / uResolution) * blurAmt;

      vec3 col = texture2D(tDiffuse, vUv).rgb * 0.4;
      col += texture2D(tDiffuse, vUv + vec2(texel.x, texel.y)).rgb * 0.15;
      col += texture2D(tDiffuse, vUv + vec2(-texel.x, texel.y)).rgb * 0.15;
      col += texture2D(tDiffuse, vUv + vec2(texel.x, -texel.y)).rgb * 0.15;
      col += texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb * 0.15;

      // Clean natural-teal grading without crushing shadows
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = mix(vec3(0.96, 1.0, 1.05), vec3(0.9, 0.95, 1.08), uNightMix);
      vec3 highTint = mix(vec3(1.01, 1.0, 0.98), vec3(0.96, 0.98, 1.04), uNightMix);
      col *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, luma));

      // Soft optical vignette
      vec2 uvCenter = vUv - 0.5;
      float vig = 1.0 - dot(uvCenter, uvCenter) * 0.24;
      col *= clamp(vig, 0.76, 1.0);

      // Micro film grain
      float grain = (rand(vUv + fract(uTime)) - 0.5) * 0.008;
      col += grain;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `
};
