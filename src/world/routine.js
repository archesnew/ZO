const routines = {
  grower: [2, 0, 0.14, 0.16, 0.65],
  trader: [3, 1, 0.18, 0.19, 0.69],
  artisan: [1, 5, 0.13, 0.21, 0.69],
  musician: [5, 2, 0.29, 0.24, 0.71],
  keeper: [4, 0, 0.15, 0.17, 0.65],
  watch: [4, 0, 0.03, 0.04, 0.98],
  child: [5, 2, 0.24, 0.17, 0.59]
};

const clamp = (number) => Math.max(0, Math.min(1, number));

export function planRoutine(person) {
  const [first, second, opens, trip, closes] = routines[person.role] || routines.artisan;
  const seed = (person.id * 181 % 997) / 997;
  const direction = person.id % 2 ? 1 : -1;
  const home = direction > 0 ? 0.07 + seed * 0.23 : 0.93 - seed * 0.23;
  return {
    role: person.role,
    route: person.id % 3 === 0 ? second : first,
    nightWatch: person.role === 'watch' && person.id % 3 !== 0,
    starts: opens + seed * 0.10,
    ends: closes - seed * 0.08,
    home,
    side: direction > 0 ? 0 : 1,
    distance: direction * (0.28 + seed * 0.14),
    trip,
    lane: (seed - 0.5) * 1.07,
    seed
  };
}

export function activeRoutine(plan, time, day, shortage) {
  if (plan.nightWatch) {
    const progress = ((time + plan.seed) * 3) % 2;
    return { progress: 0.08 + (1 - Math.abs(progress - 1)) * 0.84, forward: progress < 1, moving: true };
  }
  if (time < plan.starts || time > plan.ends + plan.trip * 0.55) return null;

  const rest = Math.min(plan.starts + plan.trip, plan.ends - 0.02);
  const walkingOut = time < rest;
  const walkingHome = time > plan.ends;
  const turn = (day + Math.floor(plan.seed * 8)) % 5;
  const work = clamp(plan.home + plan.distance + (turn - 2) * 0.018);
  const destination = shortage && plan.role === 'trader' ? clamp(work + 0.045) : work;
  const amount = walkingOut
    ? clamp((time - plan.starts) / (rest - plan.starts))
    : walkingHome ? 1 - clamp((time - plan.ends) / (plan.trip * 0.55)) : 1;

  return {
    progress: plan.home + (destination - plan.home) * clamp((amount - 0.25) / 0.75),
    doorway: clamp(amount * 4),
    forward: (destination > plan.home) !== walkingHome,
    moving: walkingOut || walkingHome
  };
}
