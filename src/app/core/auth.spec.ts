import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Auth, authGuard, authInterceptor, guestGuard } from './auth';

const user = { id: 1, name: 'Admin PropPilot', email: 'admin@proppilot.dev', role: 'admin' };

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return {
    auth: TestBed.inject(Auth),
    http: TestBed.inject(HttpClient),
    backend: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
  };
}

async function loggedIn() {
  const ctx = setup();
  const pending = ctx.auth.login('admin@proppilot.dev', 'proppilot');
  ctx.backend.expectOne('/api/auth/login').flush({ user });
  await pending;
  return ctx;
}

const guard = (fn: typeof authGuard) =>
  TestBed.runInInjectionContext(() => fn({} as never, {} as never));

const flushMicrotasks = () => new Promise((r) => setTimeout(r));

describe('Auth', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.inject(HttpTestingController).verify();
  });

  it('starts logged out', () => {
    const { auth } = setup();
    expect(auth.isLoggedIn()).toBe(false);
    expect(auth.user()).toBeNull();
  });

  it('keeps only the profile (never a token) and restores it on reload', async () => {
    const { auth } = await loggedIn();
    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.user()?.name).toBe('Admin PropPilot');
    expect(JSON.parse(localStorage.getItem('proppilot.user')!)).toEqual(user);
    expect(JSON.stringify(localStorage)).not.toMatch(/token/i);

    TestBed.resetTestingModule();
    expect(setup().auth.user()).toEqual(user);
  });

  it('removes the token stored by older versions', () => {
    localStorage.setItem('proppilot.session', JSON.stringify({ token: 'old-jwt', user }));
    setup();
    expect(localStorage.getItem('proppilot.session')).toBeNull();
  });

  it('adds the CSRF and language headers, and no Authorization header', async () => {
    const { http, backend } = await loggedIn();
    void firstValueFrom(http.get('/api/properties'));
    const req = backend.expectOne('/api/properties').request;
    expect(req.headers.get('X-Requested-With')).toBe('PropPilot');
    expect(req.headers.get('X-Lang')).toBe('es');
    expect(req.headers.has('Authorization')).toBe(false);
  });

  it('renews the session on a 401 and replays the request', async () => {
    const { http, backend } = await loggedIn();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ user }), { status: 200 }));
    const pending = firstValueFrom(http.get<{ ok: boolean }>('/api/dashboard'));
    backend.expectOne('/api/dashboard').flush({}, { status: 401, statusText: 'Unauthorized' });
    await flushMicrotasks();
    backend.expectOne('/api/dashboard').flush({ ok: true });
    await expect(pending).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/refresh', expect.objectContaining({ method: 'POST' }));
  });

  it('shares one refresh between concurrent 401s', async () => {
    const { auth } = await loggedIn();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ user }), { status: 200 }));
    await Promise.all([auth.refresh(), auth.refresh(), auth.refresh()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('logs out and goes to /login when the session cannot be renewed', async () => {
    const { auth, http, backend, router } = await loggedIn();
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
    const req = firstValueFrom(http.get('/api/dashboard'));
    backend.expectOne('/api/dashboard').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(req).rejects.toMatchObject({ status: 401 });
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('proppilot.user')).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('revokes the session on the server when logging out', async () => {
    const { auth, router } = await loggedIn();
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    auth.logout();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }));
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('keeps the user on the login page when credentials are wrong', async () => {
    const { auth, backend, router } = setup();
    const navigate = vi.spyOn(router, 'navigateByUrl');
    const pending = auth.login('admin@proppilot.dev', 'mal');
    backend.expectOne('/api/auth/login').flush({ message: 'Credenciales incorrectas' }, { status: 401, statusText: 'Unauthorized' });
    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(navigate).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('guards private and guest-only routes', async () => {
    setup();
    expect(String(guard(authGuard))).toBe('/login');
    expect(guard(guestGuard)).toBe(true);

    TestBed.resetTestingModule();
    await loggedIn();
    expect(guard(authGuard)).toBe(true);
    expect(String(guard(guestGuard))).toBe('/');
  });
});
