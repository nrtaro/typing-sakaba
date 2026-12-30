import { FLICK_RULESET, type ScoreSubmission } from '../core/ranking';
import { RankingClient } from '../ui/rankingClient';

/** スマホ版の順位表。どの通信にも platform=flick を付け、PC版の表とは混ざらない */
export class MobileRankingClient extends RankingClient {
  constructor(fetcher: typeof fetch = (...args) => fetch(...args)) {
    super((path, init) => fetcher(`${String(path)}${String(path).includes('?') ? '&' : '?'}platform=flick`, init));
  }

  override submit(value: ScoreSubmission, turnstile: string | null = null) {
    return super.submit({ ...value, ruleset: FLICK_RULESET }, turnstile);
  }
}
