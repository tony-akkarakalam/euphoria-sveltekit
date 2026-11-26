export interface PublicRecord { score: number; seconds: number; date: string }
export interface Pilot {
    id: string;
    name: string;
    best: PublicRecord | null;
    recent: PublicRecord[];
    rank: number | null;
}
export interface RankingEntry extends PublicRecord { rank: number; name: string; you: boolean }
export interface Board { ranking: RankingEntry[]; player: Pilot | null }
export interface IssuedRun { seed: number; token: string; version?: number }
export interface AcceptedRun extends PublicRecord { personalBest: boolean }
