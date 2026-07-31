export const PLAYER_BOT_OPTIONS = ['heuristic', 'mcts'] as const;
export type BotType = typeof PLAYER_BOT_OPTIONS[number];
