package com.ssafy.be.global.response.error;

import org.springframework.http.HttpStatus;

public interface BaseErrorType {

    HttpStatus getStatus();

    String getCode();

    String getMessage();
}