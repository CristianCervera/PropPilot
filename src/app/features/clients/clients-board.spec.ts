import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../../core/api';
import { Client } from '../../core/models';
import { ClientsBoard } from './clients-board';

const client = (id: number): Client =>
  ({
    id,
    name: `Cliente ${id}`,
    email: null,
    phone: null,
    type: 'comprador',
    status: 'nuevo',
    source: null,
    budgetMin: null,
    budgetMax: null,
    preferences: {},
    notes: null,
    leadScore: null,
  }) as unknown as Client;

describe('ClientsBoard', () => {
  const api = { clients: vi.fn(), conversations: vi.fn() };

  beforeEach(() => {
    api.clients.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: Api, useValue: api }],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(ClientsBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('requests one capped page of clients', async () => {
    api.clients.mockResolvedValue({ items: [client(1), client(2)], total: 2 });
    const el = await render();
    expect(api.clients).toHaveBeenCalledWith({ limit: 500 });
    expect(el.textContent).toContain('Cliente 2');
    expect(el.querySelector('[data-testid=truncated]')).toBeNull();
  });

  it('says when only part of the clients are shown', async () => {
    api.clients.mockResolvedValue({ items: [client(1)], total: 900 });
    const el = await render();
    expect(el.querySelector('[data-testid=truncated]')!.textContent).toContain('900');
  });
});
