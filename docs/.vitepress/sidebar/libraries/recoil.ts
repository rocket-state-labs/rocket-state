import { page, type SidebarItem } from '../page';

/**
 * The sidebar of Recoil's own documentation (`/libraries/recoil/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const recoilHub: SidebarItem[] = [
  {
    text: 'Recoil',
    items: [
      page('Your atoms, read by your agent', '/libraries/recoil/'),
      page('Connect your RecoilRoot', '/libraries/recoil/setup', [
        ['<ReportRecoilState />', 'reportrecoilstate'],
        ['useReportRecoilState()', 'hook'],
        ['rocketStateMcp', 'session'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('Atoms, changes and effects', '/libraries/recoil/what-the-agent-reads', [
        ['atom', 'transactions'],
        ['effects', 'atom-effects'],
      ]),
      page('Selectors, read without running them', '/libraries/recoil/selectors', [
        ['selectors', 'selectors'],
        ['selector', 'after-the-render'],
      ]),
      page('Labels, families and roots', '/libraries/recoil/labels', [
        ['identify', 'identify'],
        ['atomFamily', 'families'],
        ['<RecoilRoot>', 'several-roots'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('What never leaves, and what it costs', '/libraries/recoil/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A second root, found step by step', '/libraries/recoil/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/recoil', '/libraries/recoil/reference', [
        ['<ReportRecoilState />', 'reportrecoilstate'],
        ['useReportRecoilState()', 'usereportrecoilstate'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/recoil/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/recoil/engine')],
  },
];
