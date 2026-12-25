import type { RulesPage } from '../board/rules-panel.ts';
import { type CrowdConfig, type Heckle, heckleText } from './shared.ts';

const seconds = (ms: number): string => `${ms / 1000} seconds`;

/** The crowd's page of the rules panel, in the Umpire's voice, for a board of `size` squares a side. */
export function rulesPage(config: CrowdConfig, heckles: readonly Heckle[], size: number): RulesPage {
  return {
    title: 'Speaking up',
    lines: [
      { rules: ['R30'], text: 'Press Y to talk to your own side. The other side cannot hear it, and neither can the stands.' },
      {
        rules: ['R32'],
        text: `Press P on your side's turn for a point of order: ${seconds(config.pointOfOrderMs)} more on the glass. You have one a match, and a turn takes one.`,
      },
      {
        rules: ['R33'],
        text: 'On their turn, click the piece you think they will move. Change your mind until they do. Only you see it, until you are right.',
      },
      {
        rules: ['R31'],
        text: `Anyone here may heckle, once every ${seconds(config.heckleGapMs)}: ${heckles.map((h) => `${h.key} ${heckleText(h, size)}`).join('  ')}`,
      },
      {
        rules: ['R34'],
        text: `The ribbon goes to whoever on each side has had the most offers played this match, from ${config.ribbonFrom} up.`,
      },
    ],
  };
}
