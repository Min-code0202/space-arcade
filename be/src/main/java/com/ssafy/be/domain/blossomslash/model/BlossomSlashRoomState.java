package com.ssafy.be.domain.blossomslash.model;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class BlossomSlashRoomState {
    private final String roomId;
    private final Map<String, BlossomSlashPlayer> playersByNickname = new HashMap<>();
    private boolean finalRankingPublished;

    public BlossomSlashRoomState(String roomId) {
        this.roomId = roomId;
    }

    public String roomId() {
        return roomId;
    }

    public BlossomSlashPlayer getPlayer(String nickname) {
        return playersByNickname.get(nickname);
    }

    public void putPlayer(BlossomSlashPlayer player) {
        playersByNickname.put(player.nickname(), player);
    }

    public List<BlossomSlashPlayer> players() {
        return new ArrayList<>(playersByNickname.values());
    }

    public boolean finalRankingPublished() {
        return finalRankingPublished;
    }

    public void markFinalRankingPublished() {
        this.finalRankingPublished = true;
    }
}
