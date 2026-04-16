package com.ssafy.be.global.auth.security.userdetails;

import com.ssafy.be.domain.user.exception.UserErrorType;
import com.ssafy.be.domain.user.model.Guest;
import com.ssafy.be.domain.user.repository.GuestRepository;
import com.ssafy.be.global.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.time.Duration;

@RequiredArgsConstructor
@Service
public class GuestDetailsServiceImpl implements UserDetailsService {
    @Value("${jwt.refresh-expiration}")
    private long refreshExpiration;
    private final GuestRepository guestRepository;

    @Override
    public UserDetails loadUserByUsername(String userId) throws UsernameNotFoundException {
        Guest guest = guestRepository.findById(Long.valueOf(userId))
                .orElseThrow(() -> new BusinessException(UserErrorType.USER_NOT_FOUND));

        guestRepository.save(Long.valueOf(userId), guest, Duration.ofMillis(refreshExpiration));
        guestRepository.saveNickname(guest.nickname(), Duration.ofMillis(refreshExpiration));

        return CustomUserDetails.of(guest.userId(), guest.userId().toString());
    }
}