package com.ssafy.be.domain.mztyping.repository;

import com.ssafy.be.domain.mztyping.entity.Sentence;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;


@Repository
public interface SentenceRepository extends JpaRepository<Sentence, Long> {

    @Query("SELECT s FROM Sentence s ORDER BY RAND()")
    Sentence findRandom();
}
