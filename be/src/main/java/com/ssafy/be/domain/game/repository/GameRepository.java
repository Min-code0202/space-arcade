package com.ssafy.be.domain.game.repository;

import com.ssafy.be.domain.game.entity.Game;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GameRepository extends JpaRepository<Game, Long> {

    @Query("SELECT g.id FROM Game g")
    List<Long> findAllIds();
}
