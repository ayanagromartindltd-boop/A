import type { CityId, Language, PriceReport } from '../types/market';

export type TrustTier = 'top' | 'trusted' | 'regular' | 'new';

export interface ContributorStats {
  authorUid: string;
  authorName: string;
  reportCount: number;
  totalConfirmations: number;
  latestReportMs: number;
  tier: TrustTier;
}

export function getTrustTier(reportCount: number, totalConfirmations: number): TrustTier {
  if (reportCount >= 5 && totalConfirmations >= 10) return 'top';
  if (reportCount >= 3 || totalConfirmations >= 5) return 'trusted';
  if (reportCount >= 2 || totalConfirmations >= 2) return 'regular';
  return 'new';
}

export function getTrustBadgeLabel(tier: TrustTier, lang: Language): string | null {
  if (tier === 'top') return lang === 'bn' ? 'শীর্ষ অবদানকারী' : 'Top Contributor';
  if (tier === 'trusted') return lang === 'bn' ? 'বিশ্বস্ত ক্রেতা' : 'Trusted Reporter';
  if (tier === 'regular') return lang === 'bn' ? 'নিয়মিত' : 'Regular';
  return null;
}

export function computeContributors(
  reports: PriceReport[],
  cityId?: CityId
): ContributorStats[] {
  const byAuthor = new Map<string, Omit<ContributorStats, 'tier'>>();

  for (const report of reports) {
    if (report.status !== 'active') continue;
    if (cityId && report.cityId !== cityId) continue;

    const existing = byAuthor.get(report.authorUid);
    if (!existing) {
      byAuthor.set(report.authorUid, {
        authorUid: report.authorUid,
        authorName: report.authorName,
        reportCount: 1,
        totalConfirmations: Math.max(0, report.confirmCount || 0),
        latestReportMs: report.createdAtMs || 0,
      });
    } else {
      existing.reportCount += 1;
      existing.totalConfirmations += Math.max(0, report.confirmCount || 0);
      if ((report.createdAtMs || 0) > existing.latestReportMs) {
        existing.latestReportMs = report.createdAtMs || 0;
        existing.authorName = report.authorName;
      }
    }
  }

  return Array.from(byAuthor.values())
    .map((entry) => ({
      ...entry,
      tier: getTrustTier(entry.reportCount, entry.totalConfirmations),
    }))
    .sort((a, b) => {
      if (b.totalConfirmations !== a.totalConfirmations) {
        return b.totalConfirmations - a.totalConfirmations;
      }
      if (b.reportCount !== a.reportCount) {
        return b.reportCount - a.reportCount;
      }
      return b.latestReportMs - a.latestReportMs;
    });
}

export function buildContributorMap(reports: PriceReport[]): Map<string, ContributorStats> {
  const list = computeContributors(reports);
  const map = new Map<string, ContributorStats>();
  for (const c of list) {
    map.set(c.authorUid, c);
  }
  return map;
}
