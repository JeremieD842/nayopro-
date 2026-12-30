import type {
  CielOuvertFormulaId,
  CielOuvertFormulaLimits,
  CielOuvertMarketWindow,
  CielOuvertScheduleConfig,
} from '../src/types.ts';

export const CIEL_OUVERT_DEFAULT_PRICES_USD: Record<CielOuvertFormulaId, number> = {
  '2H': 5,
  '6H': 12,
  '10H': 20,
  '24H': 35,
};

export const CIEL_OUVERT_DEFAULT_LIMITS: Record<CielOuvertFormulaId, CielOuvertFormulaLimits> = {
  '2H': { maxPhotos: 5, maxVideos: 1, maxLiveMinutes: 120 },
  '6H': { maxPhotos: 15, maxVideos: 3, maxLiveMinutes: 360 },
  '10H': { maxPhotos: 25, maxVideos: 6, maxLiveMinutes: 600 },
  '24H': { maxPhotos: 40, maxVideos: 10, maxLiveMinutes: 1440 },
};

export function getKinshasaTimeParts(nowMs = Date.now()): {
  dateIso: string;
  hour: number;
  minute: number;
  minutesOfDay: number;
  timeLabel: string;
} {
  // Kinshasa (WAT) = UTC+1 toute l'année
  const kinMs = nowMs + 3600 * 1000;
  const d = new Date(kinMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const dateIso = `${year}-${month}-${day}`;
  const timeLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { dateIso, hour, minute, minutesOfDay: hour * 60 + minute, timeLabel };
}

export function formatKinshasaClockTime(nowMs = Date.now()): string {
  const kinMs = nowMs + 3600 * 1000;
  const d = new Date(kinMs);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function parseHhMmToMinutes(
  raw: string | undefined,
  fallbackMinutes: number,
  treatZeroAsEnd = false
): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((raw || '').trim());
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 24 || min < 0 || min > 59) {
    return fallbackMinutes;
  }
  const total = h * 60 + min;
  if (treatZeroAsEnd && total === 0) return 24 * 60;
  return Math.min(24 * 60, total);
}

export function buildDefaultCielOuvertSchedule(nowMs = Date.now()): CielOuvertScheduleConfig {
  const { dateIso } = getKinshasaTimeParts(nowMs);
  return {
    enabled: false,
    mode: 'FERME',
    dailyStartTime: '08:00',
    dailyEndTime: '22:00',
    startDateIso: dateIso,
    durationDays: 7,
    title: 'Grand Marché Ciel Ouvert NAYOpro',
    subtitle: 'Ventes en direct TikTok-Live, stock automatique & factures certifiées',
    bannerText: 'MARCHÉ CIEL OUVERT - EN DIRECT',
    commissionPercent: 0,
    priceCurrency: 'USD',
    formulaPriceCurrencies: { '2H': 'USD', '6H': 'USD', '10H': 'USD', '24H': 'USD' },
    formulaPrices: { ...CIEL_OUVERT_DEFAULT_PRICES_USD },
    formulaPricesUsd: { ...CIEL_OUVERT_DEFAULT_PRICES_USD },
    formulaLimits: {
      '2H': { ...CIEL_OUVERT_DEFAULT_LIMITS['2H'] },
      '6H': { ...CIEL_OUVERT_DEFAULT_LIMITS['6H'] },
      '10H': { ...CIEL_OUVERT_DEFAULT_LIMITS['10H'] },
      '24H': { ...CIEL_OUVERT_DEFAULT_LIMITS['24H'] },
    },
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export function computeCielOuvertMarketWindow(
  schedule: CielOuvertScheduleConfig,
  nowMs = Date.now()
): CielOuvertMarketWindow {
  const kin = getKinshasaTimeParts(nowMs);
  const dailyStartTime = /^\d{2}:\d{2}$/.test(schedule.dailyStartTime || '') ? schedule.dailyStartTime : '08:00';
  const dailyEndTime = /^\d{2}:\d{2}$/.test(schedule.dailyEndTime || '') ? schedule.dailyEndTime : '22:00';
  const durationDays = Math.max(1, Math.min(30, Math.round(Number(schedule.durationDays) || 1)));
  const startDateIso = /^\d{4}-\d{2}-\d{2}$/.test(schedule.startDateIso || '')
    ? schedule.startDateIso
    : kin.dateIso;

  if (!schedule.enabled || schedule.mode === 'FERME') {
    return {
      isOpen: false,
      status: 'FERME',
      reason: 'Le Marché Ciel Ouvert est actuellement fermé par l’Administrateur.',
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: 0,
      remainingMinutesToday: 0,
    };
  }

  if (schedule.mode === 'OUVERT') {
    const startMin = parseHhMmToMinutes(dailyStartTime, 0, false);
    const endMin = parseHhMmToMinutes(dailyEndTime, 24 * 60, true);
    const spanMin = Math.max(60, endMin > startMin ? endMin - startMin : 24 * 60 - startMin);
    return {
      isOpen: true,
      status: 'OUVERT',
      reason: 'Marché Ciel Ouvert en direct maintenant.',
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: 1,
      remainingMinutesToday: spanMin,
      windowEndAtIso: new Date(nowMs + spanMin * 60000).toISOString(),
    };
  }

  // Mode PROGRAMME : respect strict des heures de début et de fin par jour × durationDays
  const startDayMs = Date.parse(`${startDateIso}T00:00:00.000Z`);
  const todayMs = Date.parse(`${kin.dateIso}T00:00:00.000Z`);
  const dayDiff = Math.floor((todayMs - startDayMs) / 86400000);
  const startMin = parseHhMmToMinutes(dailyStartTime, 8 * 60, false);
  const endMin = parseHhMmToMinutes(dailyEndTime, 22 * 60, true);

  if (dayDiff < 0) {
    return {
      isOpen: false,
      status: 'PROGRAMME_ATTENTE',
      reason: `Ouverture programmée le ${startDateIso} de ${dailyStartTime} à ${dailyEndTime} (heure de Kinshasa).`,
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: 0,
      remainingMinutesToday: 0,
    };
  }
  if (dayDiff >= durationDays) {
    return {
      isOpen: false,
      status: 'FERME',
      reason: `Session programmée terminée (${durationDays} jour(s) écoulé(s)). La vérification des codes reste active.`,
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: durationDays,
      remainingMinutesToday: 0,
    };
  }

  const inWindow =
    endMin > startMin
      ? kin.minutesOfDay >= startMin && kin.minutesOfDay < endMin
      : kin.minutesOfDay >= startMin || kin.minutesOfDay < endMin;

  if (!inWindow) {
    return {
      isOpen: false,
      status: 'PROGRAMME_ATTENTE',
      reason: `Jour ${dayDiff + 1}/${durationDays} — Horaires programmés : ${dailyStartTime} à ${dailyEndTime} (Kinshasa, il est ${kin.timeLabel}).`,
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: dayDiff + 1,
      remainingMinutesToday: 0,
    };
  }

  const remainingMin =
    endMin > startMin
      ? Math.max(0, endMin - kin.minutesOfDay)
      : kin.minutesOfDay >= startMin
        ? 24 * 60 - kin.minutesOfDay + endMin
        : Math.max(0, endMin - kin.minutesOfDay);

  return {
    isOpen: true,
    status: 'PROGRAMME_EN_COURS',
    reason: `Jour ${dayDiff + 1}/${durationDays} en cours (${dailyStartTime} → ${dailyEndTime}, Kinshasa).`,
    kinshasaNowLabel: kin.timeLabel,
    kinshasaDateIso: kin.dateIso,
    dailyStartTime,
    dailyEndTime,
    durationDays,
    currentDayIndex: dayDiff + 1,
    remainingMinutesToday: remainingMin,
    windowEndAtIso: new Date(nowMs + remainingMin * 60000).toISOString(),
  };
}

export function normalizeCielOuvertSchedulePayload(
  raw: Record<string, unknown>,
  fallback?: CielOuvertScheduleConfig
): CielOuvertScheduleConfig {
  const base = fallback || buildDefaultCielOuvertSchedule();
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled;
  const rawMode = String(raw.mode || '').trim().toUpperCase();
  const mode: 'OUVERT' | 'PROGRAMME' | 'FERME' = !enabled
    ? 'FERME'
    : rawMode === 'PROGRAMME' || rawMode === 'OUVERT'
      ? rawMode
      : base.mode === 'PROGRAMME'
        ? 'PROGRAMME'
        : 'OUVERT';

  const dailyStartTime = /^\d{2}:\d{2}$/.test(String(raw.dailyStartTime || ''))
    ? String(raw.dailyStartTime)
    : base.dailyStartTime;
  const dailyEndTime = /^\d{2}:\d{2}$/.test(String(raw.dailyEndTime || ''))
    ? String(raw.dailyEndTime)
    : base.dailyEndTime;
  const startDateIso = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.startDateIso || ''))
    ? String(raw.startDateIso)
    : base.startDateIso;
  const durationDays = Math.max(
    1,
    Math.min(30, Math.round(Number(raw.durationDays ?? base.durationDays) || 7))
  );

  const formulaIds: CielOuvertFormulaId[] = ['2H', '6H', '10H', '24H'];
  const priceCurrency =
    String(raw.priceCurrency || base.priceCurrency || 'USD')
      .trim()
      .toUpperCase() || 'USD';

  const rawPriceCurs = (raw.formulaPriceCurrencies || {}) as Record<string, unknown>;
  const formulaPriceCurrencies: Record<CielOuvertFormulaId, string> = {
    '2H': String(rawPriceCurs['2H'] || base.formulaPriceCurrencies?.['2H'] || priceCurrency).toUpperCase(),
    '6H': String(rawPriceCurs['6H'] || base.formulaPriceCurrencies?.['6H'] || priceCurrency).toUpperCase(),
    '10H': String(rawPriceCurs['10H'] || base.formulaPriceCurrencies?.['10H'] || priceCurrency).toUpperCase(),
    '24H': String(rawPriceCurs['24H'] || base.formulaPriceCurrencies?.['24H'] || priceCurrency).toUpperCase(),
  };

  const rawPricesUsd = (raw.formulaPricesUsd || {}) as Record<string, unknown>;
  const formulaPricesUsd: Record<CielOuvertFormulaId, number> = {
    '2H': Math.max(0.01, Number(rawPricesUsd['2H'] ?? base.formulaPricesUsd?.['2H'] ?? CIEL_OUVERT_DEFAULT_PRICES_USD['2H'])),
    '6H': Math.max(0.01, Number(rawPricesUsd['6H'] ?? base.formulaPricesUsd?.['6H'] ?? CIEL_OUVERT_DEFAULT_PRICES_USD['6H'])),
    '10H': Math.max(0.01, Number(rawPricesUsd['10H'] ?? base.formulaPricesUsd?.['10H'] ?? CIEL_OUVERT_DEFAULT_PRICES_USD['10H'])),
    '24H': Math.max(0.01, Number(rawPricesUsd['24H'] ?? base.formulaPricesUsd?.['24H'] ?? CIEL_OUVERT_DEFAULT_PRICES_USD['24H'])),
  };

  const rawPrices = (raw.formulaPrices || {}) as Record<string, unknown>;
  const formulaPrices: Record<CielOuvertFormulaId, number> = {
    '2H': Math.max(0.01, Number(rawPrices['2H'] ?? base.formulaPrices?.['2H'] ?? formulaPricesUsd['2H'])),
    '6H': Math.max(0.01, Number(rawPrices['6H'] ?? base.formulaPrices?.['6H'] ?? formulaPricesUsd['6H'])),
    '10H': Math.max(0.01, Number(rawPrices['10H'] ?? base.formulaPrices?.['10H'] ?? formulaPricesUsd['10H'])),
    '24H': Math.max(0.01, Number(rawPrices['24H'] ?? base.formulaPrices?.['24H'] ?? formulaPricesUsd['24H'])),
  };

  const rawLimits = (raw.formulaLimits || {}) as Record<string, Record<string, unknown> | undefined>;
  const formulaLimits = {} as Record<CielOuvertFormulaId, CielOuvertFormulaLimits>;
  for (const id of formulaIds) {
    const inc = rawLimits[id] || {};
    const bLim = base.formulaLimits?.[id] || CIEL_OUVERT_DEFAULT_LIMITS[id];
    const maxLiveMinutes = Number.isFinite(Number(inc.maxLiveMinutes))
      ? Math.max(0, Math.min(10080, Math.round(Number(inc.maxLiveMinutes))))
      : bLim.maxLiveMinutes;
    const liveAllowed =
      typeof inc.liveAllowed === 'boolean' ? inc.liveAllowed && maxLiveMinutes > 0 : maxLiveMinutes > 0;
    const nextLim: CielOuvertFormulaLimits = {
      maxPhotos: Math.max(1, Math.min(500, Math.round(Number(inc.maxPhotos ?? bLim.maxPhotos) || bLim.maxPhotos))),
      maxVideos: Math.max(0, Math.min(100, Math.round(Number(inc.maxVideos ?? bLim.maxVideos) ?? bLim.maxVideos))),
      maxLiveMinutes: liveAllowed ? maxLiveMinutes : 0,
      liveAllowed,
    };
    if (typeof inc.bannerIncluded === 'boolean') {
      nextLim.bannerIncluded = inc.bannerIncluded;
    } else if (typeof bLim.bannerIncluded === 'boolean') {
      nextLim.bannerIncluded = bLim.bannerIncluded;
    }
    if (typeof inc.bannerLabel === 'string' && inc.bannerLabel.trim()) {
      nextLim.bannerLabel = inc.bannerLabel.trim().slice(0, 120);
    } else if (bLim.bannerLabel) {
      nextLim.bannerLabel = bLim.bannerLabel;
    }
    if (inc.commissionPercent !== undefined && inc.commissionPercent !== null && inc.commissionPercent !== '') {
      const cNum = Number(inc.commissionPercent);
      if (Number.isFinite(cNum)) {
        nextLim.commissionPercent = Math.max(0, Math.min(50, Math.round(cNum * 100) / 100));
      }
    } else if (bLim.commissionPercent !== undefined) {
      nextLim.commissionPercent = bLim.commissionPercent;
    }
    formulaLimits[id] = nextLim;
  }

  const rawComm = Number(raw.commissionPercent ?? base.commissionPercent ?? 0);
  const commissionPercent = Number.isFinite(rawComm)
    ? Math.max(0, Math.min(50, Math.round(rawComm * 100) / 100))
    : 0;

  return {
    enabled,
    mode,
    dailyStartTime,
    dailyEndTime,
    startDateIso,
    durationDays,
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 140)
        : base.title,
    subtitle:
      typeof raw.subtitle === 'string'
        ? raw.subtitle.trim().slice(0, 240)
        : base.subtitle,
    bannerText:
      typeof raw.bannerText === 'string' && raw.bannerText.trim()
        ? raw.bannerText.trim().slice(0, 120)
        : base.bannerText,
    commissionPercent,
    priceCurrency,
    formulaPriceCurrencies,
    formulaPrices,
    formulaPricesUsd,
    formulaLimits,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt.trim()
        : base.updatedAt,
    ...(typeof raw.updatedBy === 'string' && raw.updatedBy.trim()
      ? { updatedBy: raw.updatedBy.trim() }
      : base.updatedBy
        ? { updatedBy: base.updatedBy }
        : {}),
  };
}

export function isCielOuvertClientOpen(
  schedule?: CielOuvertScheduleConfig | null,
  marketWindow?: CielOuvertMarketWindow | null,
  nowMs = Date.now()
): boolean {
  if (!schedule || !schedule.enabled || schedule.mode === 'FERME') return false;
  const win = marketWindow || computeCielOuvertMarketWindow(schedule, nowMs);
  return Boolean(win.isOpen);
}
