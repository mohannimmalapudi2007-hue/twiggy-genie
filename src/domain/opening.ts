export function getIstMinutesOfDay(date: Date): number {
  // Asia/Kolkata is UTC+5:30 (330 minutes), no DST
  const istMs = date.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

export function parseOpenHours(openHours: string): { startMin: number; endMin: number; startStr: string; endStr: string } {
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(openHours.trim());
  if (!match) {
    throw new Error(`Invalid open_hours format: ${openHours}`);
  }
  const startMin = Number(match[1]) * 60 + Number(match[2]);
  const endMin = Number(match[3]) * 60 + Number(match[4]);
  return {
    startMin,
    endMin,
    startStr: `${match[1]}:${match[2]}`,
    endStr: `${match[3]}:${match[4]}`,
  };
}

export function isWithinOpenHours(openHours: string, now: Date): { within: boolean; opensAt: string } {
  const { startMin, endMin, startStr } = parseOpenHours(openHours);
  const currentMin = getIstMinutesOfDay(now);

  if (startMin <= endMin) {
    // Same-day range, e.g. 10:00-23:00 (open at 10:00, closed at 23:00)
    return {
      within: currentMin >= startMin && currentMin < endMin,
      opensAt: startStr,
    };
  }
  // Crosses midnight, e.g. 18:00-02:00
  return {
    within: currentMin >= startMin || currentMin < endMin,
    opensAt: startStr,
  };
}

export function isRestaurantOpenAt(
  restaurant: { isOpen: boolean; openHours: string },
  now: Date,
  enforceOpenHours = true
): { open: boolean; reason?: string; opensAt?: string } {
  if (!restaurant.isOpen) {
    const { startStr } = parseOpenHours(restaurant.openHours);
    return {
      open: false,
      reason: `Restaurant is currently closed (is_open=false). Regular hours: ${restaurant.openHours} IST.`,
      opensAt: startStr,
    };
  }
  if (!enforceOpenHours) {
    return { open: true };
  }
  const { within, opensAt } = isWithinOpenHours(restaurant.openHours, now);
  if (!within) {
    return {
      open: false,
      reason: `Restaurant is outside operating hours (${restaurant.openHours} IST). Opens at ${opensAt} IST.`,
      opensAt,
    };
  }
  return { open: true };
}
