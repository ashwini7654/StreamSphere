import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthForm } from '@/components/auth/AuthForm';
import { ContentCard } from '@/components/catalog/ContentCard';
import { Navbar } from '@/components/layout/Navbar';
import { PlaybackErrorBanner } from '@/components/player/PlaybackErrorBanner';
import {
  CatalogSkeletonGrid,
  EmptyState,
  ErrorState,
} from '@/components/ui/StateViews';
import type { ContentItem, User } from '@/types/api';

let mockUser: User | null = null;

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: mockUser,
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}));

describe('StreamSphere Frontend Components', () => {
  it('renders catalog card metadata, loading skeleton, and empty/error states', () => {
    const sampleItem: ContentItem = {
      id: '11111111-1111-4111-8111-111111111111',
      title: 'Distributed Systems at Scale',
      slug: 'distributed-systems-at-scale',
      description: 'Deep dive into resilient streaming.',
      status: 'published',
      maturity_rating: 'PG',
      duration_seconds: 2400,
      category_id: '22222222-2222-4222-8222-222222222222',
      category_name: 'Technology',
      category_slug: 'technology',
      created_at: new Date().toISOString(),
    };

    render(
      <div>
        <ContentCard item={sampleItem} />
        <CatalogSkeletonGrid count={2} />
        <EmptyState title="Empty Title" description="Nothing here" />
        <ErrorState message="Failed to load" />
      </div>
    );

    expect(screen.getByText('Distributed Systems at Scale')).toBeInTheDocument();
    expect(screen.getByText('Technology')).toBeInTheDocument();
    expect(screen.getByText('PG')).toBeInTheDocument();
    expect(screen.getByText('40m 00s')).toBeInTheDocument();
    expect(screen.getByLabelText('Loading catalog')).toBeInTheDocument();
    expect(screen.getByText('Empty Title')).toBeInTheDocument();
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
  });

  it('rejects invalid email and short password in AuthForm before submission', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    render(<AuthForm mode="login" onSubmitValues={onSubmit} />);

    await user.type(screen.getByLabelText(/email/i), 'not-an-email');
    await user.type(screen.getByLabelText(/password/i), '123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/please enter a valid email address/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/password must be at least 8 characters/i)
      ).toBeInTheDocument();
    });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('renders actionable messages for 403 expired subscription and 409 concurrent stream limit', () => {
    const { rerender } = render(
      <PlaybackErrorBanner
        status={403}
        code="ENTITLEMENT_REQUIRED"
        message="Subscription expired"
      />
    );

    expect(screen.getByText('Active subscription required')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /view subscription plans/i })
    ).toHaveAttribute('href', '/subscriptions');

    rerender(
      <PlaybackErrorBanner
        status={409}
        code="MAX_CONCURRENT_STREAMS_REACHED"
        message="Concurrent stream limit reached (1/1)"
      />
    );

    expect(screen.getByText('Concurrent stream limit reached')).toBeInTheDocument();
    expect(
      screen.getByText('Concurrent stream limit reached (1/1)')
    ).toBeInTheDocument();
  });

  it('hides role-gated nav links for viewer and shows them for administrator', () => {
    mockUser = {
      id: 'u1',
      email: 'viewer@streamsphere.local',
      role: 'viewer',
      status: 'active',
    };
    const { rerender } = render(<Navbar />);

    expect(screen.queryByRole('link', { name: 'Studio' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Media Ops' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();

    mockUser = {
      id: 'u2',
      email: 'admin@streamsphere.local',
      role: 'administrator',
      status: 'active',
    };
    rerender(<Navbar />);

    expect(screen.getByRole('link', { name: 'Studio' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Media Ops' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
  });
});
