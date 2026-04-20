# Auth Specification

## Overview

This service uses **JWT-based guest auth** — no registration or password required. A nickname is submitted and the server issues a JWT for all subsequent requests.

---

## Sign-in Flow

```
FE: POST /api/v1/auth/sign-in  { nickname: "길동이" }
                ↓
BE: Generate UUID, create battle tag if nickname is duplicate, save to Redis, issue JWT
                ↓
Response:
  Header:  Authorization: Bearer <accessToken>
  Cookie:  refreshToken=<token> (HttpOnly, 7 days)
  Body:    { nickname: "길동이#123" }
```

---

## Endpoints

| Method | Path | Auth Required | Description |
|--------|------|---------------|-------------|
| POST | `/api/v1/auth/sign-in` | No | Submit nickname → receive JWT |
| POST | `/api/v1/auth/reissue` | No (cookie) | Reissue accessToken via refreshToken cookie |

---

## JWT Usage

| Where | How |
|-------|-----|
| REST API calls | `Authorization: Bearer <accessToken>` header |
| WebSocket CONNECT | `Authorization: Bearer <accessToken>` STOMP header |

---

## Public Endpoints (no JWT required)

- `POST /api/v1/auth/**`
- `GET /api/v1/rooms/**`
- `/ws-connect/**` (JWT still validated inside STOMP interceptor on CONNECT)

---

## FE Requirements

1. Call `POST /api/v1/auth/sign-in` with nickname on entry
2. Store `accessToken` from `Authorization` response header
3. Attach token to all API requests and WebSocket CONNECT
4. Handle `401` by calling `/api/v1/auth/reissue` (cookie sent automatically) and retrying

---

## Known Issues

| ID | Issue | Status |
|----|-------|--------|
| AUTH-01 | FR-003 specified 4-digit suffix (`#1234`) but confirmed as 3 digits (`#123`) | Resolved |
