const routines = {
  grower: [2, 0, 0.14, 0.16, 0.65],
  trader: [3, 1, 0.18, 0.19, 0.69],
  artisan: [1, 5, 0.13, 0.21, 0.69],
  musician: [5, 2, 0.29, 0.24, 0.71],
  miller: [3, 2, 0.17, 0.19, 0.66],
  mason: [0, 2, 0.15, 0.19, 0.68],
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
  const start = plan.nightWatch ? 0.78 + plan.seed * 0.09 : plan.starts;
  const overnight = time < 0.5 && (plan.nightWatch || plan.event && plan.ends > 1);
  const shiftDay = overnight ? day - 1 : day;
  const late = !plan.event && !plan.nightWatch && plan.role !== 'child' && (shiftDay + Math.floor(plan.seed * 997)) % 13 === 0;
  const end = plan.nightWatch ? 1.06 + plan.seed * 0.025 : late ? 0.86 + plan.seed * 0.02 : plan.ends;
  const shiftTime = time + Number(overnight);
  if (shiftTime < start || shiftTime > end + plan.trip * 0.55) return null;

  const rest = Math.min(start + plan.trip, end - 0.02);
  const walkingOut = shiftTime < rest;
  const walkingHome = shiftTime > end;
  const turn = (shiftDay + Math.floor(plan.seed * 8)) % 5;
  const work = clamp(plan.home + plan.distance + (turn - 2) * 0.018);
  const destination = plan.nightWatch ? clamp(plan.home < 0.5 ? Math.max(work, 0.72) : Math.min(work, 0.28))
    : plan.destination ?? (shortage && plan.role === 'trader' ? clamp(work + 0.045) : work);
  const amount = walkingOut
    ? clamp((shiftTime - start) / (rest - start))
    : walkingHome ? 1 - clamp((shiftTime - end) / (plan.trip * 0.55)) : 1;
  if (amount <= 0) return null;

  const onPatrol = plan.nightWatch && !walkingOut && !walkingHome;
  const first = plan.stroll ? rest : Math.max(rest, plan.ends);
  const stayingOut = (late || plan.stroll) && !walkingOut && !walkingHome && shiftTime > first;
  const phase = onPatrol ? (shiftTime - rest) / (end - rest) : stayingOut ? (shiftTime - first) / (end - first) : 0;
  const pace = Math.sin(phase * Math.PI * (onPatrol ? 3 : 1));
  const wandering = (onPatrol || stayingOut) && Math.abs(pace) > 0.00001;
  const direction = destination >= plan.home ? 1 : -1;
  const excursion = (onPatrol ? 0.29 * Math.abs(pace) : 0.15 * Math.sin(phase * Math.PI)) * direction;
  const hasBranch = plan.destination !== undefined && !plan.nightWatch;

  return {
    progress: clamp(plan.home + (destination - plan.home) * clamp((amount - 0.25) / (hasBranch ? 0.55 : 0.75)) - excursion),
    branch: hasBranch ? clamp((amount - 0.8) / 0.2) * (stayingOut ? 1 - Math.sin(phase * Math.PI) : 1) : 0,
    doorway: clamp(amount * 4),
    forward: wandering ? direction * Math.cos(phase * Math.PI * (onPatrol ? 3 : 1)) * Math.sign(pace) < 0
      : (destination > plan.home) !== walkingHome,
    moving: walkingOut || walkingHome || wandering,
    returning: walkingHome
  };
}

export function familyRoutine(plan, family, time) {
  if (time < 0.72) return { ...plan, event: true, ends: Math.min(0.52, plan.ends) };
  const seed = (family * 131 % 997) / 997;
  return { ...plan, event: true, stroll: true, seed, starts: 0.73 + seed * 0.012, ends: 0.85,
    trip: 0.085, distance: (plan.home < 0.5 ? 1 : -1) * 0.25 };
}

export function concertRoutine(plan, concert) {
  const opening = concert.opens - 0.14 - plan.seed * 0.035;
  return {
    ...plan, event: true, starts: opening, trip: concert.opens - opening - 0.012,
    ends: concert.closes + plan.seed * 0.02
  };
}
