# Bot Player Integration Plan

Working notes for wiring a bot-controlled player (heuristics first, MCTS later) into the game.
Core idea: a serializable `BotType` tag on each player drives construction of a runtime-only
`IBotController`, which gets asked for a response instead of waiting on HTTP whenever it's that
player's turn to decide something.

## Touch points (tag must work for BOTH fresh games AND reloads)

Two separate `Player` construction paths exist — both need to know about `botType`, or a bot will
work right after creation and silently lose its controller on the next reload (or vice versa).

- [ ] `src/common/bots/BotType.ts` — the enum (`heuristic` / `mcts` / `none`). **Done.**
- [ ] `src/common/models/NewGameConfig.ts` — add `botType` to `NewPlayerModel` so the create-game
      payload can carry it from client to server.
- [ ] `src/client/components/create/CreateGameForm.vue` + `defaultCreateGameModel.ts` — render an
      actual control per seat and give it a default value.
- [ ] `src/server/routes/ApiCreateGame.ts` (~line 96-97) — fresh-game construction path:
      `gameReq.players.map((p) => new Player(...))`. Needs to read `botType` off the incoming
      player config and set it on the new `Player`.
- [ ] `src/server/IPlayer.ts` / `src/server/Player.ts` — hold the `botType` field and the runtime
      `botController` field; construct the controller (small factory, mirrors the `CardName` →
      `ICard` pattern in `src/server/createCard.ts`) whenever `botType !== 'none'`.
- [ ] `src/server/SerializedPlayer.ts` — add `botType` so it survives persistence.
- [ ] `src/server/Player.ts` `deserialize()` (~line 1858) — reload path. Read `d.botType` and
      reconstruct the controller here too. This runs every time `GameLoader` pulls a game back
      from the database, not just once — it's the counterpart to the `ApiCreateGame.ts` path
      above.

## The hook (decided: override `setWaitingFor`)

`player.waitingFor` is only ever assigned in one place: inside `setWaitingFor()`
(`Player.ts:1708-1720`; `setWaitingForSafely` funnels through it too). That's the single choke
point for every decision a player ever needs to make, including nested chains
(`OrOptions` → `SelectCard` → `SelectPayment`, etc.).

- [ ] In `setWaitingFor()`, if `this.botController` is set: instead of storing `input`/`cb` for
      HTTP polling, immediately call `this.botController.produceResponse(input)` and feed the
      result into `this.process(...)`, synchronously, in the same tick.

Confirmed while checking this: no separate "wake the bot up" mechanism is needed. `Game.ts:1183`
(`startActionsForPlayer`) and `Game.ts:1843` (post-reload resume) already call
`player.takeAction()` proactively from the engine for whichever player is active, bot or human.
Once the `setWaitingFor` hook exists, a bot's entire turn — including reload/resume — resolves
itself automatically as a side effect of the engine's existing turn-driving logic.

## Planned build order

1. **Frontend wiring** (no serialization/runtime logic yet):
   - `BotType` enum in `common/bots` — done.
   - `NewPlayerModel.botType` field.
   - Render/select it in `CreateGameForm.vue` / `defaultCreateGameModel.ts`.
   - `ApiCreateGame.ts` passes it into `new Player(...)` for fresh games.
2. **Serialization + construction**:
   - `IPlayer`/`Player` hold the field and construct the controller.
   - `SerializedPlayer.botType` exists.
   - `Player.deserialize` reconstructs the controller on every reload.
   - The `setWaitingFor` hook (above) — needed for the controller to actually do anything once
     constructed.
3. **Bot logic**: implement `HeuristicsBotController.produceResponse`.

## Open items / things to revisit later (not blocking now)

- MCTS controller reusing `HeuristicsBotController` as its rollout/default policy.
- Whether `botType` needs to be exposed anywhere in the live-game `PlayerModel` (e.g. a "bot" badge
  in the UI during play), as opposed to only at game-creation time.
