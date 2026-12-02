import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Api } from '../../core/api';
import { PropertyDetail as Detail } from '../../core/models';
import { Toasts } from '../../shared/toast';
import { PropertyDetailPage } from './property-detail';

const property: Detail = {
  id: 3,
  reference: 'PP-1003',
  title: 'Ático con terraza en Chamberí',
  description: 'Luminoso',
  type: 'atico',
  operation: 'venta',
  status: 'disponible',
  price: 895000,
  area: 120,
  bedrooms: 3,
  bathrooms: 2,
  floor: 7,
  yearBuilt: 1975,
  energyRating: 'C',
  features: ['terraza', 'ascensor'],
  images: [],
  address: 'Calle Mayor 1',
  city: 'Madrid',
  district: 'Chamberí',
  postalCode: '28010',
  lat: null,
  lng: null,
  highlighted: false,
  aiValuation: null,
  ownerId: null,
  agentId: 1,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
  owner: null,
  agent: null,
  visits: [],
};

describe('PropertyDetailPage', () => {
  const api = {
    property: vi.fn(),
    propertyMatches: vi.fn(),
    updateProperty: vi.fn(),
    deleteProperty: vi.fn(),
    conversations: vi.fn(),
  };

  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.property.mockResolvedValue(property);
    api.propertyMatches.mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Api, useValue: api },
      ],
    });
  });

  async function render(id = '3') {
    const fixture = TestBed.createComponent(PropertyDetailPage);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, component: fixture.componentInstance };
  }

  it('loads the property and its matches', async () => {
    const { el } = await render();
    expect(api.property).toHaveBeenCalledWith(3);
    expect(api.propertyMatches).toHaveBeenCalledWith(3);
    expect(el.querySelector('h1')!.textContent).toContain('Ático con terraza en Chamberí');
    expect(el.textContent).toContain('PP-1003');
  });

  it('shows the error when the property does not exist', async () => {
    api.property.mockRejectedValue(new HttpErrorResponse({ status: 404, error: { message: 'Inmueble no encontrado' } }));
    const { el } = await render('999');
    expect(el.textContent).toContain('Inmueble no encontrado');
  });

  it('changes the status and confirms it', async () => {
    api.updateProperty.mockResolvedValue({ ...property, status: 'reservado' });
    const show = vi.spyOn(TestBed.inject(Toasts), 'show');
    const { component } = await render();
    await component.changeStatus('reservado');
    expect(api.updateProperty).toHaveBeenCalledWith(3, { status: 'reservado' });
    expect(show).toHaveBeenCalled();
  });

  it('deletes and goes back to the list', async () => {
    api.deleteProperty.mockResolvedValue(undefined);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const { component } = await render();
    await component.remove();
    expect(api.deleteProperty).toHaveBeenCalledWith(3);
    expect(navigate).toHaveBeenCalledWith('/properties');
  });

  it('stays on the page and explains a forbidden delete', async () => {
    api.deleteProperty.mockRejectedValue(
      new HttpErrorResponse({ status: 403, error: { message: 'Solo el agente asignado o un administrador puede hacer esto.' } }),
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    const error = vi.spyOn(TestBed.inject(Toasts), 'error');
    const { component } = await render();
    await component.remove();
    expect(navigate).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('Solo el agente asignado o un administrador puede hacer esto.');
  });
});
