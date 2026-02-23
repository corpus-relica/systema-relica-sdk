# Dual-SDK Architecture - Implementation Status

## ✅ Completed

### Phase 0: Protocol Package
- [x] Common types and interfaces in `@relica/sdk-protocol`
- [x] Entity commands enum
- [x] Quintessential types constants
- [x] CommonJS module format (compatible with both NestJS and Vite)

### Phase 1: Backend SDK + NestJS Integration
- [x] Backend SDK core in `@relica/sdk-backend`
- [x] PortalAdapter for backend-Portal communication
- [x] EntitiesController with REST endpoints (`/entities/*`)
- [x] EntitiesGateway with WebSocket support
- [x] JWT authentication guard added to controller
- [x] In-memory cache and pub/sub adapters

### Phase 2: Frontend SDK + React Integration
- [x] Frontend SDK core in `@relica/sdk-frontend`
- [x] SemanticEntity with Proxy-based method resolution
- [x] WebSocket client for real-time updates
- [x] React Context provider (`RelicaSDKProvider`)
- [x] React hooks (`useEntity`, `useEntities`, `useCreateEntity`, `useDeleteEntity`)
- [x] App.tsx integration with authentication check
- [x] ES modules format (Vite compatible)

### Testing Infrastructure
- [x] Both servers verified to start successfully
- [x] SDK Test component created and added to Dashboard
- [x] Test documentation (`SDK_TEST_INSTRUCTIONS.md`)
- [x] Frontend default backend URL updated to port 4001
- [x] `.env.local` created for development

## 🔧 In Progress - Authentication Fix

### Current Issue
Backend returns "User token not set" error when frontend makes requests.

### Root Cause
The EntitiesController is trying to extract `req.user.portalToken` from the JWT payload, but the request object may not be properly populated by the JWT guard.

### Changes Made
1. Added `@UseGuards(JwtAuthGuard)` to EntitiesController
2. Added token extraction logic to each controller method:
   ```typescript
   // DEPRECATED: setUserToken() is unsafe in multi-user contexts.
   // Use withToken() for request-scoped auth isolation:
   const scoped = this.sdk.withToken(req.user.portalToken);
   const entity = await scoped.get(uid);
   ```

### Still To Verify
- Frontend IS sending Authorization header correctly ✅
- WebSocket IS trying to connect with token as query param ✅
- Need to verify JWT guard is populating `req.user` correctly

### Files Modified
- `lightcone_nestjs/src/entities/entities.controller.ts` - Added auth guard and token extraction
- `lightcone_ts/.env.local` - Created with correct backend URL (4001)
- `lightcone_ts/src/App.tsx` - Updated default backend URL to 4001

## 🚧 Pending Work

### Phase 3: Testing & Events UI Migration
- [ ] Fix authentication token passing issue
- [ ] Test basic entity fetch via SDK
- [ ] Test entity creation via SDK
- [ ] Test real-time WebSocket updates
- [ ] Migrate EventsDash component to use SDK hooks
- [ ] Replace `useEventsStore()` with `useEntities(OCCURRENCE)`
- [ ] Replace event CRUD API calls with entity methods

### Phase 4: Backend Cleanup
- [ ] Remove old EventsSDKService (once Events UI is migrated)
- [ ] Remove legacy EventsController routes
- [ ] Keep only: auth, SDK endpoints, WebSocket
- [ ] Update documentation
- [ ] Add monitoring/observability

## 🐛 Known Issues

### Issue #1: Authentication Token Not Reaching Backend SDK
**Error**: `User token not set` when calling `/entities?kindUid=193671`

**Analysis**:
- Frontend SDK sends `Authorization: Bearer <token>` header ✅
- EntitiesController has `@UseGuards(JwtAuthGuard)` ✅
- Controller tries to extract `req.user.portalToken` ✅
- Backend SDK throws error when token not set ✅

**Possible Solutions**:
1. Verify JWT guard is properly configured in EntitiesModule
2. Check if `req.user` is actually populated after guard runs
3. Ensure JWT secret matches between auth service and entities module
4. Add logging to see what `req.user` contains

### Issue #2: WebSocket Connection Failing
**Error**: Firefox can't establish connection to `ws://localhost:4001/`

**Analysis**:
- EntitiesGateway is configured and initialized ✅
- Gateway expects token in query param or auth ✅
- Frontend SDK passes token as query param ✅

**Possible Solutions**:
1. Check if WebSocket is properly initialized in main.ts
2. Verify CORS configuration for WebSocket
3. Check if Socket.IO client version matches server version
4. Add WebSocket connection logging on backend

## 📁 Key Files

### Backend (NestJS)
- `lightcone_nestjs/src/entities/entities.controller.ts` - REST API endpoints
- `lightcone_nestjs/src/entities/entities.gateway.ts` - WebSocket gateway
- `lightcone_nestjs/src/entities/entities.module.ts` - Module configuration
- `lightcone_nestjs/src/entities/portal-adapter.ts` - Portal integration

### Frontend (React)
- `lightcone_ts/src/sdk/RelicaSDKProvider.tsx` - SDK context provider
- `lightcone_ts/src/sdk/hooks.ts` - React hooks for entities
- `lightcone_ts/src/components/SDKTest.tsx` - Test component
- `lightcone_ts/src/App.tsx` - SDK initialization on auth

### SDK Packages
- `packages/relica-sdk-protocol/` - Shared types (CommonJS)
- `packages/relica-sdk-backend/` - Backend implementation (CommonJS)
- `packages/relica-sdk-frontend/` - Frontend implementation (ES modules)

## 🔍 Debug Commands

### Check Backend Logs
```bash
cd lightcone_nestjs
yarn start:dev
# Look for EntitiesModule initialization
# Check for JWT guard errors
# Monitor Portal adapter calls
```

### Check Frontend Logs
```bash
cd lightcone_ts
yarn dev
# Open browser DevTools Console
# Look for SDK debug messages
# Check Network tab for failed requests
# Check WS tab for WebSocket connection
```

### Test Authentication Manually
```bash
# Get a token
TOKEN=$(curl -X POST http://localhost:4001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"your-username","password":"your-password"}' \
  | jq -r '.access_token')

# Test entities endpoint
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4001/entities?kindUid=193671"
```

## 📝 Next Steps

1. **Debug Authentication** ⚠️ PRIORITY
   - Add console.log to controller to see what `req.user` contains
   - Verify JWT guard is actually running
   - Check JWT secret configuration

2. **Fix WebSocket**
   - Verify Socket.IO is properly initialized
   - Check WebSocket CORS settings
   - Test connection with token

3. **Complete Testing**
   - Once auth is fixed, test full SDK flow
   - Verify entity fetch works
   - Verify entity creation works
   - Test real-time updates

4. **Migrate Events UI**
   - Start with read-only (list events)
   - Then add create/update/delete
   - Verify optimistic updates work

## 🎯 Success Criteria

Before moving to Phase 4, we need:
- [ ] SDK Test component shows "✅ SDK Ready!"
- [ ] "Load Events" button successfully fetches and displays events
- [ ] "Create Test Event" button creates new event
- [ ] New events appear in real-time across multiple browser windows
- [ ] No console errors or failed network requests
- [ ] WebSocket connection established and stable
