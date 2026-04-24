package com.ssafy.be.domain.mztyping.repository;

import com.ssafy.be.domain.mztyping.entity.Sentence;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Optional;


@Repository
public interface SentenceRepository extends JpaRepository<Sentence, Long> {

    @Query(value = "SELECT * FROM sentence ORDER BY RAND() LIMIT 1", nativeQuery = true)
    Optional<Sentence> findRandom();
}
