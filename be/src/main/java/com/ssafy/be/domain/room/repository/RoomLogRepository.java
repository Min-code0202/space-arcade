package com.ssafy.be.domain.room.repository;

import com.ssafy.be.domain.room.entity.RoomLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface RoomLogRepository extends JpaRepository<RoomLog, Long> {
}
