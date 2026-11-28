import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MenuCard } from '../components/menu/MenuCard';
import { StatusTimeline } from '../components/orders/StatusTimeline';
import { QRCodeCard } from '../components/orders/QRCodeCard';
import { MenuItem } from '../types';

const sampleItem: MenuItem = {
  id: 'item-1',
  canteenId: 'canteen-1',
  name: 'Masala Dosa',
  slug: 'masala-dosa',
  description: 'Crispy rice crepe with spiced potato masala.',
  price: 60,
  prepTimeMins: 8,
  isVeg: true,
  isAvailable: true,
  ratingAvg: 4.7,
  ratingCount: 25,
  tags: ['Bestseller'],
  category: { id: 'cat-1', name: 'Breakfast', slug: 'breakfast', sortOrder: 1 },
};

describe('Frontend Core Components', () => {
  it('MenuCard shows AVAILABLE and calls onAddToCart when clicked', async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<MenuCard item={sampleItem} onAddToCart={onAdd} />);

    expect(screen.getByText('Masala Dosa')).toBeInTheDocument();
    expect(screen.getByText('AVAILABLE')).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: /add to cart/i });
    expect(btn).not.toBeDisabled();
    fireEvent.click(btn);
    await waitFor(() => {
      expect(onAdd).toHaveBeenCalledWith('item-1');
    });
  });

  it('MenuCard shows OUT OF STOCK and disables ordering when unavailable', () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(
      <MenuCard item={{ ...sampleItem, isAvailable: false }} onAddToCart={onAdd} />
    );

    expect(screen.getAllByText('OUT OF STOCK').length).toBeGreaterThan(0);
    const btn = screen.getByRole('button', { name: /unavailable/i });
    expect(btn).toBeDisabled();
  });

  it('StatusTimeline renders all 5 stages and highlights PREPARING', () => {
    render(<StatusTimeline status="PREPARING" />);
    expect(screen.getByText('ORDER PLACED')).toBeInTheDocument();
    expect(screen.getByText('RECEIVED')).toBeInTheDocument();
    expect(screen.getByText('PREPARING')).toBeInTheDocument();
    expect(screen.getByText('READY')).toBeInTheDocument();
    expect(screen.getByText('COLLECTED')).toBeInTheDocument();
    expect(screen.getByText('Current')).toBeInTheDocument();
  });

  it('QRCodeCard displays token code, order ID, and pickup counter', () => {
    render(
      <QRCodeCard
        tokenCode="A102"
        qrSignature={'a'.repeat(64)}
        orderNumber="SC-2026-00102"
        counterName="Counter 2"
      />
    );
    expect(screen.getByText('A102')).toBeInTheDocument();
    expect(screen.getByText('SC-2026-00102')).toBeInTheDocument();
    expect(screen.getByText('Counter 2')).toBeInTheDocument();
  });
});
