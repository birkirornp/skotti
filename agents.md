# Skotti — Card Game Specification & Engineering Guide

## Project Overview
Skotti is a two-phase trick/duel card game played with a standard 52-card deck.
- **v1 Scope:** Single-player web app (1 human player vs. configurable 2–6 AI bots; 3–7 total players, default 5).
- **Future Scope:** Online multiplayer. Therefore, **all game logic MUST live in a pure, framework-agnostic TypeScript engine (`src/engine/`)** with zero React or DOM dependencies.

## Tech Stack
- **Framework:** React + TypeScript + Vite
- **Styling:** Tailwind CSS
- **Testing:** Vitest (unit tests for all game rules and edge cases)

## Architecture
- `src/engine/types.ts` — Card, Suit, Rank, Player, GameState, Action types.
- `src/engine/preGame.ts` — Pure state transitions for Phase 1 (Pre-Game).
- `src/engine/mainGame.ts` — Pure state transitions for Phase 2 (Main Game).
- `src/engine/ai.ts` — Bot decision logic for both phases.
- `src/engine/engine.test.ts` — Vitest suite covering normal flow and all edge cases.
- `src/components/` — React UI (table layout, cards, action log, player hand, phase banner).

---

## Official Game Rules: Skotti

### Core Setup
- Standard 52-card deck. Ranks: `2` (lowest) through `Ace` (highest, value 14).
- Players sit in a clockwise circle (Index `0` -> `1` -> ... -> `N-1` -> `0`).

### Phase 1: Pre-Game (Building Main Game Piles)
1. **Deal:** Each player receives 3 cards. Remaining deck is placed face-down in the center.
2. **Suits:** Suits do NOT matter in Phase 1. Only rank matters.
3. **Starting Duel:** Player to the left of the dealer (Attacker) duels the next active player to their left (Defender).
4. **Playing a Duel:**
   - Attacker plays 1 card from hand.
   - Defender plays 1 card from hand. **Defender may freely choose any card** (they are NOT forced to play a higher card even if they have one).
   - **Immediate Draw:** Both players draw 1 card from the center deck immediately after playing (if the deck has more than 1 card remaining), keeping hand size at 3 while possible.
5. **Duel Outcomes:**
   - **Attacker's card > Defender's card:** Attacker wins all cards in the duel and adds them face-down to their personal `mainGamePile`. Attacker continues dueling the *same* Defender.
   - **Defender's card > Attacker's card:** Defender wins all cards in the duel and adds them face-down to their personal `mainGamePile`. Defender becomes the new Attacker and duels the next active player to their left.
   - **Tie (Stalemate):** Both players draw immediately (if deck > 1 card) and continue playing cards into the same duel pile. The first player to play a higher card wins the *entire* accumulated duel pile.
   - **Stalemate Out-of-Cards Edge Case:** If a tie occurs and one or both players have 0 cards left in hand to continue the stalemate, each player takes back the cards they personally played into that stalemate into their own `mainGamePile`.
6. **The Last Card ("Tromp"):**
   - The very last card in the center deck CANNOT be drawn into a player's hand during Phase 1.
   - When only 1 card remains in the deck and a player is next to draw, they claim that card face-down (unseen by everyone) as the `trompCard`.
7. **Running Out of Cards & Ending Phase 1:**
   - Once a player's hand is empty (and the deck is depleted), they are skipped in the duel circle.
   - If an Attacker wins a duel with their last card, the Defender becomes the new Attacker against the next active player to their left.
   - When only 1 player has cards remaining in hand, those leftover cards go directly into their `mainGamePile`.
8. **Transition to Phase 2:**
   - The player who claimed the `trompCard` reveals it. Its suit becomes `trumpSuit`, and the card is added to their `mainGamePile`.
   - Every player's `mainGamePile` becomes their hand for Phase 2.
   - Any player with 0 cards in their `mainGamePile` is immediately safe ("won") and sits out Phase 2.

### Phase 2: Main Game (Shedding Cards)
1. **Goal:** Empty your hand. There is no single winner—there is only **one loser** (the last player remaining with cards). Their remaining card count is their **"Skott"**.
2. **First Starter:** The player who revealed the `trompCard` starts Round 1. (If they somehow have 0 cards, the next active player to their left starts.)
3. **Playing a Round:**
   - The Starter plays any card from their hand to start the active pile.
   - Play moves clockwise to the next active player. On their turn, a player may either **beat the current top card** OR **pick up the entire active pile**.
   - **Legal Beat Rules:**
     - If top card is NOT trump: play a higher rank of the *same suit*, OR play *any trump card* (trumps may be played at any time, even if holding a higher card of the led suit).
     - If top card IS trump: must play a *higher rank trump*.
   - **Voluntary Pickup:** A player may ALWAYS choose to pick up the active pile into their hand, even if they hold a legal beating card. If they have no legal play, they must pick up.
   - **After Pickup:** The round ends. The next active player to the left of the player who picked up becomes the Starter for the next round.
4. **"An End" (Closing the Circle):**
   - If every active player in the circle plays a card without anyone picking up (i.e., `cardsInPile === activePlayerCount` at the start of the round), the last player to play closes the circle ("an end").
   - All cards in the active pile are **permanently discarded** from the game.
   - The player who closed the circle starts the next round.
   - **Going Out on "An End":** If that player closed the circle with their very last card, they are out of the game, and the next active player to their left starts the next round.
5. **Going Out & Game Over:**
   - Whenever a player plays their last card, they are immediately out (safe), shrinking the active circle.
   - The game ends when only **1 active player** remains. Display the loser and their "Skott" count.

## Coding Conventions
- Keep functions small, pure, and strongly typed.
- Never mutate `GameState` in place; return new state objects.
- Write Vitest unit tests before building the UI.