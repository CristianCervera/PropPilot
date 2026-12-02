import { HttpErrorResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../../core/api';
import { Briefing, DashboardStats } from '../../core/models';
import { CopilotStore } from '../copilot/copilot.store';
import { Dashboard } from './dashboard';

const stats: DashboardStats = {
  kpis: {
    activeListings: 12,
    portfolioSaleValue: 8_400_000,
    monthlyRentValue: 9_800,
    newClients30d: 5,
    visitsDone30d: 7,
    upcomingVisits: 3,
  },
  propertiesByStatus: [
    { status: 'disponible', total: 12 },
    { status: 'vendido', total: 2 },
  ],
  propertiesByCity: [{ city: 'Madrid', total: 8, avgPriceM2: 6200 }],
  propertiesByType: [{ type: 'piso', total: 9 }],
  clientPipeline: [{ status: 'nuevo', total: 4 }],
  upcomingVisits: [],
  hotLeads: [],
  staleListings: [],
};

const briefing: Briefing = {
  headline: 'Día tranquilo',
  summary: 'Tres visitas y un lead caliente.',
  priorities: [],
} as unknown as Briefing;

describe('Dashboard', () => {
  const api = { dashboard: vi.fn(), aiBriefing: vi.fn(), health: vi.fn(), conversations: vi.fn() };

  beforeEach(() => {
    sessionStorage.clear();
    Object.values(api).forEach((fn) => fn.mockReset());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Api, useValue: api },
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the portfolio KPIs', async () => {
    api.dashboard.mockResolvedValue(stats);
    const { el } = await render();
    expect(api.dashboard).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('12');
    expect(el.textContent).toContain('Madrid');
  });

  it('shows the API error when the stats cannot be loaded', async () => {
    api.dashboard.mockRejectedValue(new HttpErrorResponse({ status: 500, error: { message: 'Base de datos caída' } }));
    const { el } = await render();
    expect(el.textContent).toContain('Base de datos caída');
  });

  it('only calls the AI for the briefing when asked, and caches it for the day', async () => {
    api.dashboard.mockResolvedValue(stats);
    api.aiBriefing.mockResolvedValue(briefing);
    const { fixture, el } = await render();
    expect(api.aiBriefing).not.toHaveBeenCalled();

    const component = fixture.componentInstance;
    await component.loadBriefing(true);
    fixture.detectChanges();
    expect(el.textContent).toContain('Día tranquilo');
    expect(api.aiBriefing).toHaveBeenCalledTimes(1);

    await component.loadBriefing();
    expect(api.aiBriefing).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('proppilot.briefing')).toContain('Día tranquilo');
  });

  it('shows why the briefing failed (e.g. AI not configured)', async () => {
    api.dashboard.mockResolvedValue(stats);
    api.aiBriefing.mockRejectedValue(new HttpErrorResponse({ status: 503, error: { message: 'La IA no está configurada' } }));
    const { fixture, el } = await render();
    await fixture.componentInstance.loadBriefing(true);
    fixture.detectChanges();
    expect(el.textContent).toContain('La IA no está configurada');
  });

  it('opens the copilot with a prepared prompt', async () => {
    api.dashboard.mockResolvedValue(stats);
    const open = vi.spyOn(TestBed.inject(CopilotStore), 'open').mockImplementation(() => {});
    const { fixture } = await render();
    fixture.componentInstance.findBuyers(4, 'Ático en Chamberí');
    expect(open).toHaveBeenCalledWith(expect.stringContaining('Ático en Chamberí'));
  });
});
