// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test } from 'vitest';
import ProjectPartners from './ProjectPartners.svelte';

afterEach(cleanup);

test('renders Strapi logos, links, custom coordinator label, and custom mobile expand count', async () => {
  render(ProjectPartners, {
    eyebrow: 'CONSORTIUM',
    heading: 'CMS Partners',
    summary: 'Managed in Strapi.',
    coordinatorLabel: 'LEAD PARTNER',
    mobileInitialCount: 2,
    showAllLabel: 'Show all {count} orgs',
    showFewerLabel: 'Hide extra orgs',
    partners: [
      {
        name: 'Coord Org',
        fullName: 'Coordinator Organisation',
        country: 'AUSTRIA',
        logo: 'https://cms.example.test/uploads/coord.png',
        logoAlt: 'Coord logo',
        linkUrl: 'https://coord.example.org/',
        coordinator: true,
      },
      { name: 'Partner Two', fullName: 'Second Org', country: 'GERMANY', coordinator: false },
      { name: 'Partner Three', fullName: 'Third Org', country: 'FRANCE', coordinator: false },
    ],
  });

  expect(screen.getByText('LEAD PARTNER')).toBeTruthy();
  const logo = screen.getByRole('img', { name: 'Coord logo' });
  expect(logo.getAttribute('src')).toBe('https://cms.example.test/uploads/coord.png');
  const coordLink = screen.getByRole('link', { name: 'Coord Org' });
  expect(coordLink.getAttribute('href')).toBe('https://coord.example.org/');

  const items = screen.getAllByRole('listitem');
  expect(items[0].className).toContain('col-span-2');
  expect(items[1].className).not.toContain('hidden');
  expect(items[2].className).toContain('hidden sm:flex');

  const toggle = screen.getByRole('button', { name: 'Show all 3 orgs' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(toggle.textContent).toContain('Hide extra orgs');
  expect(screen.getAllByRole('listitem')[2].className).not.toContain('hidden');
});

test('omits the mobile toggle button when partners fit within mobileInitialCount', () => {
  render(ProjectPartners, {
    heading: 'Small Consortium',
    mobileInitialCount: 3,
    partners: [
      { name: 'Alpha', fullName: 'Alpha', country: 'AUSTRIA', coordinator: true },
      { name: 'Beta', fullName: 'Beta', country: 'BELGIUM', coordinator: false },
    ],
  });

  expect(screen.queryByRole('button')).toBeNull();
});

test('renders nothing when partners is empty so no heading or gap appears', () => {
  const { container } = render(ProjectPartners, {
    eyebrow: 'CONSORTIUM',
    heading: 'Hidden heading',
    summary: 'Hidden summary',
    partners: [],
  });

  expect(container.querySelector('section')).toBeNull();
  expect(screen.queryByText('Hidden heading')).toBeNull();
  expect(screen.queryByText('CONSORTIUM')).toBeNull();
});

test('applies target="_blank" only to external URLs and handles non-ASCII headings and empty summary cleanly', () => {
  const { container } = render(ProjectPartners, {
    heading: '———',
    summary: '',
    linkLabel: 'Internal directory',
    linkHref: '/about#consortium',
    partners: [
      { name: 'External Org', fullName: '', country: '', linkUrl: 'https://external.example.org', coordinator: false },
      { name: 'Internal Org', fullName: '', country: 'EU', linkUrl: '/projects/provide', coordinator: false },
    ],
  });

  const list = container.querySelector('ul');
  expect(list.id).toBe('consortium-partners');
  expect(container.querySelector('br')).toBeNull();

  const headerLink = screen.getByRole('link', { name: 'Internal directory' });
  expect(headerLink.hasAttribute('target')).toBe(false);

  const extLink = screen.getByRole('link', { name: 'External Org' });
  expect(extLink.getAttribute('target')).toBe('_blank');
  expect(extLink.getAttribute('rel')).toBe('noopener noreferrer');

  const intLink = screen.getByRole('link', { name: 'Internal Org' });
  expect(intLink.hasAttribute('target')).toBe(false);
});
