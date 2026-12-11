// #region snippet
import { atom } from 'recoil';
import { useReportRecoilState } from 'rocket-state/adapters/recoil';

export const cartState = atom<string[]>({ key: 'Cart', default: [] });

// Rendered once, inside <RecoilRoot>
export function ReportState() {
  useReportRecoilState();
  return null;
}
// #endregion snippet
