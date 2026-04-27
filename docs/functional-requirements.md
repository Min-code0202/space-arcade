# Functional Requirements

| **ID** | **Category** | **Feature** | **Requirement** | **Notes** |
| --- | --- | --- | --- | --- |
| **FR-001** | Common | Guest Access | Users must be able to use the service without signing up. | Identified by UUID per room |
| **FR-002** | Common | Temporary User Identification | Users must be identified by UUID and nickname upon entering a room. | UUID is maintained per room |
| **FR-003** | Common | Nickname Battle Tag | Nicknames must be displayed in 'Name#123' battle tag format. | Last 3 digits are UUID suffix |
| **FR-004** | Room | Room List | Users must be able to view the list of currently created rooms. |  |
| **FR-005** | Room | Room Entry | Users must be able to select a room, set a nickname, and enter. |  |
| **FR-006** | Room | Participant Count Display | The waiting room must display the current number of participants. | Min 2 / Max 100 |
| **FR-007** | Room | Waiting List Display | The waiting list must show only the nicknames of participants. |  |
| **FR-008** | Room | Host Privileges | The room creator is designated as host and must see the game start button. |  |
| **FR-009** | Room | Minimum Start Count | A room can only start with at least 2 participants. |  |
| **FR-010** | Room | Maximum Capacity | Maximum participants per room is 100. |  |
| **FR-011** | Room | Room Entry Sync | When a user enters a room, the full participant list and room info must sync in real time. | ENTER_ROOM |
| **FR-012** | Room | Leave Room | Users must be able to leave a room. | LEAVE_ROOM |
| **FR-013** | Game | Game Start Trigger | When the host starts the game, the relay game must begin. | GAME_START |
| **FR-014** | Game | Random Game Selection | On game start, the backend must randomly select 3 mini-games without duplicates. | Players cannot know which games until started |
| **FR-015** | Game | Simultaneous Start | Each mini-game must start simultaneously for all participants. | Core relay requirement |
| **FR-016** | Game | Simultaneous End | Each mini-game must end simultaneously for all participants. | Core relay requirement |
| **FR-017** | Game | Game Loading | The platform must load the selected mini-game and insert it into the common frame. | GAME_LOAD |
| **FR-018** | Game | Start Time Sync | On mini-game start, time must be synchronized using `durationSeconds`, `serverNow`, and `serverStartedAt`. | Compensates for browser clock drift |
| **FR-019** | Game | Unified I/O Spec | Each mini-game may be implemented freely, but must conform to the common I/O specification. |  |
| **FR-020** | Game | Common Frame Insertion | Each mini-game must be inserted as a module within the common platform frame. |  |
| **FR-021** | Game | Real-time Ranking Display | During mini-games, only the position of the real-time ranking must be consistent; format and theme are up to each game. | Minimize common spec |
| **FR-022** | Game | Loading Failure Handling | If a mini-game fails to load, the user must be disconnected or the game ended with an error — simultaneous play takes priority over individual recovery. | Concurrency over individual recovery |
| **FR-023** | Score | Individual Score Submission | Each user must submit their score to the platform when a mini-game ends. | END_MINIGAME |
| **FR-024** | Score | Individual Game Result Priority | After each mini-game, that game's score statistics must be shown first. |  |
| **FR-025** | Score | Individual Game Result Scope | The individual game result screen must show the top 10 players plus the user's own rank and score. | RANK_MINIGAME |
| **FR-026** | Score | Cumulative Score Calculation | After each game ends, the cumulative total score up to that point must be calculated. |  |
| **FR-027** | Score | Intermediate Leaderboard | Between mini-games, a common leaderboard based on cumulative score must be displayed. | Unified leaderboard format |
| **FR-028** | Score | Intermediate Leaderboard Scope | The intermediate leaderboard must show the top 10 players plus the user's own rank and score. | GAME_INTERMEDIATE_RANK |
| **FR-029** | Score | Final Ranking Display | After all mini-games end, the final ranking must be shown. | GAME_END |
| **FR-030** | Score | Final Ranking Scope | The final ranking must show the top 10 players plus the user's own rank and score. |  |
| **FR-031** | Score | Tie Handling | Tied players must be assigned the same rank. | e.g., 1st, 2nd, 2nd |
| **FR-032** | Score | Medal Display | Medals must reflect tie rules — only the correct medal for the tied rank is shown. | e.g., 1st, 2nd, 2nd → Gold, Silver, Silver |
| **FR-033** | Socket | Waiting Room Entry Event | On room entry, `roomId`, `title`, `gameCount`, and `participants` must be delivered. | ENTER_ROOM |
| **FR-034** | Socket | Game Start Event | The game start event must be broadcast to all participants. | GAME_START payload null |
| **FR-035** | Socket | Random Game Load Event | The selected `gameId` and `version` based on `roomId` must be delivered. | version is a string |
| **FR-036** | Socket | Mini-game Start Event | A `START_MINIGAME` event including timer and server time must be delivered. |  |
| **FR-037** | Socket | Mini-game Ranking Event | After each mini-game ends, a `RANK_MINIGAME` event with rank and score info must be delivered. |  |
| **FR-038** | Socket | Cumulative Ranking Event | Between mini-games, a `GAME_INTERMEDIATE_RANK` event with cumulative score rankings must be delivered. |  |
| **FR-039** | Socket | Room End Event | After all games end, an `GAME_END` event with the final ranking must be delivered. |  |
