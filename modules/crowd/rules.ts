import type { RulesPage } from '../board/rules-panel.ts';
import type { CrowdConfig, Heckle } from './shared.ts';

const seconds = (ms: number): string => `${ms / 1000} seconds`;

/** The crowd's page of the rules panel, in the Umpire's voice. */
export function rulesPage(config: CrowdConfig, heckles: readonly Heckle[]): RulesPage {
  return {
    title: 'Speaking up',
    lines: [
      { rules: ['R30'], text: 'Press Y to talk to your own side. The other side cannot hear it, and neither can the stands.' },
      {
        rules: ['R31'],
        text: `Anyone here may heckle, once every ${seconds(config.heckleGapMs)}: ${heckles.map((h) => `${h.key} ${h.text}`).join('  ')}`,
      },
    ],
  };
}
