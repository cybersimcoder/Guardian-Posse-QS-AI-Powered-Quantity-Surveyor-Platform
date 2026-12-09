import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Layout } from './Layout';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';

const renderLayout = () => {
  return render(
    <Layout>
      <div data-testid="main-content">Test Content</div>
    </Layout>
  );
};

describe('Layout component responsive behavior', () => {
  let originalInnerWidth: number;
  
  beforeEach(() => {
    originalInnerWidth = window.innerWidth;
  });
  
  afterEach(() => {
    window.innerWidth = originalInnerWidth;
  });

  const setWidth = (width: number) => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
    window.dispatchEvent(new Event('resize'));
  };

  it('renders desktop sidebar when width is 1024', () => {
    setWidth(1024);
    renderLayout();
    const desktopSidebar = document.querySelector('.md\\:flex');
    expect(desktopSidebar).toBeInTheDocument();
  });

  describe('Mobile widths (320, 375, 390, 430)', () => {
    const mobileWidths = [320, 375, 390, 430];
    
    mobileWidths.forEach(width => {
      it(`renders mobile layout and handles drawer at ${width}px`, async () => {
        setWidth(width);
        renderLayout();
        
        const trigger = screen.getByRole('button', { name: /open navigation/i });
        expect(trigger).toBeInTheDocument();
        
        // Assert 44x44 touch target
        expect(trigger.className).toContain('min-h-[44px]');
        
        // Click to open
        trigger.focus();
        fireEvent.click(trigger);
        
        const dialog = await screen.findByRole('dialog', { name: /navigation menu/i });
        expect(dialog).toBeInTheDocument();
        
        // Focus moves inside dialog
        await waitFor(() => {
          expect(dialog.contains(document.activeElement)).toBe(true);
        });
        
        // Close via Escape
        fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape' });
        
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });
      });
    });
  });

  it('enforces static overflow guards', () => {
    const { container } = renderLayout();
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper).toHaveClass('overflow-hidden');
    
    const mainArea = document.querySelector('.flex-1.flex.flex-col');
    expect(mainArea).toHaveClass('min-w-0');
    expect(mainArea).toHaveClass('overflow-hidden');
    expect(mainArea).toHaveClass('h-[100dvh]');
  });

  it('removes Plan & commit and the three requested links while preserving other CRM tools', () => {
    renderLayout();
    expect(screen.queryByRole('heading', { name: /plan & commit/i })).not.toBeInTheDocument();
    for (const name of ['Pre-Meeting Brief', 'Products catalogue', 'SpiderClaw Standalone']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Meetings' })).toHaveAttribute('href', '/meetings');
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects');
  });

  it('orders visible CRM routes from discovering opportunities to reviewing the record', () => {
    renderLayout();
    const nav = screen.getByRole('navigation', { name: 'CRM workflow' });

    expect(Array.from(nav.querySelectorAll('a'), link => link.getAttribute('href'))).toEqual([
      '/',
      '/contacts', '/leads', '/clients',
      '/meetings', '/sales-ai',
      '/deals', '/pipeline',
      '/projects', '/work-orders', '/doc-intelligence',
      '/communications', '/secure-comms',
      '/platform-alignment',
      '/audit',
    ]);
    expect(Array.from(nav.querySelectorAll('h2'), heading => heading.textContent?.trim())).toEqual([
      '01 Contacts',
      '02 Meet',
      '03 Opportunities',
      '04 Deliver',
      '05 Review the record',
    ]);
    expect(screen.getByRole('link', { name: 'Opportunities' })).toHaveAttribute('href', '/deals');
    expect(nav).not.toHaveTextContent('AI-assisted meeting prep');
    expect(nav).toHaveTextContent('Governed sales-note intake');
    expect(nav).toHaveTextContent('Review and route one document');
  });

  it('keeps GP Platform Sync but removes the screenshot links and Activities', async () => {
    renderLayout();
    const removed = ['Agent Comms', 'Recruiting Moderation', 'Pi Node Status', 'SovereignPi Fleet', 'Activities', 'CM Standards', 'CM Process Guide', 'Candidates', 'Follow-ups', 'Offline Recruiting'];
    for (const name of removed) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'GP Platform Sync' })).toHaveAttribute('href', '/platform-alignment');
    expect(screen.getByRole('link', { name: 'Audit Trail' })).toHaveAttribute('href', '/audit');
    expect(screen.queryByRole('heading', { name: /define the rules/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open navigation/i }));
    const dialog = await screen.findByRole('dialog', { name: /navigation menu/i });
    for (const name of removed) {
      expect(dialog.textContent).not.toContain(name);
    }
    expect(dialog.textContent).not.toContain('Define the rules');
    expect(dialog.textContent).toContain('GP Platform Sync');
  });
});
