package com.ssafy.be.global.exception;

import com.ssafy.be.global.response.error.BaseErrorType;
import com.ssafy.be.global.response.error.ErrorResponse;
import com.ssafy.be.global.response.error.GlobalErrorType;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class GlobalExceptionHandler {

    /* BusinessException 예외 처리 */
    @ExceptionHandler(BusinessException.class)
    protected ResponseEntity<?> handleBusinessException(HttpServletRequest request, final BusinessException ex) {
        BaseErrorType error = ex.getErrorType();
        // 마지막 인자 ex로 stack trace 출력 — 튕김 추적용. 진단 후 일반 메시지로 되돌릴 것.
        log.error("{} URL: {}", error.getMessage(), request.getRequestURI(), ex);

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error));
    }

    /* Validation 실패 예외 처리 */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    protected ResponseEntity<?> handleValidationException(HttpServletRequest request, final MethodArgumentNotValidException ex) {
        Map<String, String> errors = ex.getBindingResult()
                .getFieldErrors()
                .stream()
                .collect(Collectors.toMap(FieldError::getField, FieldError::getDefaultMessage));

        BaseErrorType error = GlobalErrorType.ARGUMENT_VALID_FAILED;
        log.error("{} {} URL: {}", error.getMessage(), errors, request.getRequestURI());

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error, errors));
    }

    /* 존재하지 않는 URL 호출 예외 처리 */
    @ExceptionHandler(NoResourceFoundException.class)
    protected ResponseEntity<?> handleNoResourceFoundException(HttpServletRequest request, final NoResourceFoundException ex) {
        BaseErrorType error = GlobalErrorType.NOT_FOUND_URL;
        log.error("{} {} URL: {}", error.getMessage(), ex.getMessage(), request.getRequestURI());

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error));
    }

    /* 기타 예외 처리 */
    @ExceptionHandler(Exception.class)
    protected ResponseEntity<?> handleGeneralException(HttpServletRequest request, final Exception ex) {
        BaseErrorType error = GlobalErrorType.INTERNAL_SERVER_ERROR;
        // 마지막 인자 ex로 stack trace 출력 — 튕김/예외 추적용. 진단 후 일반 메시지로 되돌릴 것.
        log.error("{} {} URL: {}", error.getMessage(), ex.getMessage(), request.getRequestURI(), ex);

        return ResponseEntity.status(error.getStatus()).body(ErrorResponse.from(error));
    }
}

