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

  it('includes the Guardian Posse product destinations in the sidebar cluster', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: 'Products catalogue' })).toHaveAttribute('href', '/products');
    expect(screen.getByRole('link', { name: 'SpiderClaw Standalone' })).toHaveAttribute(
      'href',
      '/guardianposse-grid/spiderclaw-standalone',
    );
  });

  it('orders every CRM route by use from defining the work to reviewing its record', () => {
    renderLayout();
    const nav = screen.getByRole('navigation', { name: 'CRM workflow' });

    expect(Array.from(nav.querySelectorAll('a'), link => link.getAttribute('href'))).toEqual([
      '/',
      '/cm-standards', '/cm-process',
      '/convention', '/leads', '/contacts', '/clients',
      '/brief', '/meetings', '/sales-ai', '/deals', '/pipeline', '/projects',
      '/doc-intelligence', '/work-orders',
      '/communications', '/secure-comms', '/agent-comms', '/recruiting-moderation',
      '/platform-alignment', '/pi-node-status', '/sovereign-pi',
      '/activities', '/audit',
    ]);
    expect(Array.from(nav.querySelectorAll('h2'), heading => heading.textContent?.trim())).toEqual([
      '01 Define the rules',
      '02 Discover & qualify',
      '03 Plan & commit',
      '04 Execute & coordinate',
      '05 Review the record',
    ]);
    expect(nav).toHaveTextContent('AI-assisted meeting prep');
    expect(nav).toHaveTextContent('Governed sales-note intake');
    expect(nav).toHaveTextContent('Review and route one document');
  });
});
