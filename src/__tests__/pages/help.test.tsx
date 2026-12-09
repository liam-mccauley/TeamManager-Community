import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HelpPage from '@/app/(dashboard)/help/page';

describe('Help and Support Page', () => {
  it('renders the hero header, search bar, and primary tabs', () => {
    render(<HelpPage />);

    expect(screen.getByText('How can we help you today?')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Search guides/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Task Management Guide/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Annual Leave & Coverage/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Workload & Capacity/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Frequently Asked Questions/i })).toBeInTheDocument();
  });

  it('renders task management guide sections by default', () => {
    render(<HelpPage />);

    expect(screen.getByText('How to Create a Task')).toBeInTheDocument();
    expect(screen.getByText('Viewing & Filtering Tasks')).toBeInTheDocument();
    expect(screen.getByText('Assigning & Reassigning Tasks')).toBeInTheDocument();
  });

  it('allows switching to the Annual Leave & Coverage tab', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const leaveTab = screen.getByRole('button', { name: /Annual Leave & Coverage/i });
    await user.click(leaveTab);

    expect(screen.getByText('Annual Leave & Out of Office Management')).toBeInTheDocument();
    expect(screen.getByText('Self-Service Leave')).toBeInTheDocument();
    expect(screen.getByText('Bulk Task Reallocation')).toBeInTheDocument();
    expect(screen.getByText('Real-Time Conflict Warning')).toBeInTheDocument();
  });

  it('allows switching to the FAQs tab and expanding an accordion item', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const faqTab = screen.getByRole('button', { name: /Frequently Asked Questions/i });
    await user.click(faqTab);

    expect(screen.getByText('How do I schedule annual leave or out of office?')).toBeInTheDocument();
    expect(screen.getByText('Who can create and assign tasks?')).toBeInTheDocument();
    expect(screen.getByText('How does the Task Reassignment audit trail work?')).toBeInTheDocument();
    expect(screen.getByText('How does the "Due Today" timeframe and overdue items inclusion work?')).toBeInTheDocument();
    expect(screen.getByText('How do I filter tasks by a custom date range using the calendar picker?')).toBeInTheDocument();
    expect(screen.getByText('How does the Kanban Board view respond to status filters?')).toBeInTheDocument();
  });

  it('documents unallocated tasks, team triage queue, and multi-team capacity', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    // Check Task Management guide mentions unallocated tasks
    expect(screen.getByText(/Submit to Team \(Unallocated Queue\)/i)).toBeInTheDocument();

    // Check Workload guide documents multi-team aggregation
    const workloadTab = screen.getByRole('button', { name: /Workload & Capacity/i });
    await user.click(workloadTab);
    expect(screen.getByText(/Multi-Team Workload & Cross-Team Capacity/i)).toBeInTheDocument();

    // Check FAQs tab documents both features
    const faqTab = screen.getByRole('button', { name: /Frequently Asked Questions/i });
    await user.click(faqTab);
    expect(screen.getByText(/How do unallocated team tasks and the manager triage queue work\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How does workload capacity work for users in multiple teams\?/i)).toBeInTheDocument();
  });

  it('documents modern Kanban card layout, overflow prevention, and Team View click-to-filter', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    // Check Task Management guide documents modern Kanban card layout and Team View filtering
    expect(screen.getByText(/Modern Kanban Card Layout & Overflow Prevention/i)).toBeInTheDocument();
    expect(screen.getByText(/Team View Click-to-Filter by Member/i)).toBeInTheDocument();

    // Check Workload guide documents top-positioned workload & 1-click filtering
    const workloadTab = screen.getByRole('button', { name: /Workload & Capacity/i });
    await user.click(workloadTab);
    expect(screen.getByText(/Top-Positioned Workload & 1-Click Task Filtering/i)).toBeInTheDocument();

    // Check FAQs tab documents both features
    const faqTab = screen.getByRole('button', { name: /Frequently Asked Questions/i });
    await user.click(faqTab);
    expect(screen.getByText(/How does click-to-filter on member workload cards work on Team Overview\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How do modern Kanban task cards prevent overflow and display metadata\?/i)).toBeInTheDocument();
  });

  it('documents management hierarchy team scoping and title wrapping', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    // Check Task Management guide documents management hierarchy team scoping
    expect(screen.getByText(/Management Hierarchy & Team Scoping:/i)).toBeInTheDocument();

    // Check FAQs tab documents management hierarchy
    const faqTab = screen.getByRole('button', { name: /Frequently Asked Questions/i });
    await user.click(faqTab);
    expect(screen.getByText(/How does team scoping and management hierarchy work across tasks and teams\?/i)).toBeInTheDocument();
  });

  it('documents Company Operations Rollup, team utilisation bars, and Rollup Only board restrictions', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    // Check Workload & Capacity guide documents Company Operations Rollup
    const workloadTab = screen.getByRole('button', { name: /Workload & Capacity/i });
    await user.click(workloadTab);
    expect(screen.getByText(/Company Operations Rollup & Cross-Team Visibility/i)).toBeInTheDocument();
    expect(screen.getByText(/★ All Teams \(Company Rollup\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Total Teams/i)).toBeInTheDocument();
    expect(screen.getByText(/Company Utilisation/i)).toBeInTheDocument();
    expect(screen.getAllByText(/View Team Board/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Rollup Only/i).length).toBeGreaterThan(0);

    // Check FAQs tab documents Company Operations Rollup and Rollup Only restrictions
    const faqTab = screen.getByRole('button', { name: /Frequently Asked Questions/i });
    await user.click(faqTab);
    expect(screen.getByText(/How does the Company Operations Rollup work and why are some teams marked "Rollup Only"\?/i)).toBeInTheDocument();
  });

  it('clarifies distinction between Tasks backlog and Today\'s Plan vs Actual execution', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    // Check Task Management guide documents the distinction
    expect(screen.getByText(/Tasks Backlog vs. Today's Plan:/i)).toBeInTheDocument();

    // Check Today's Plan vs Actual tab has comparison card
    const todayTab = screen.getByRole('button', { name: /Today's Plan vs Actual/i });
    await user.click(todayTab);
    expect(screen.getByText(/Tasks Backlog \(\/tasks\) vs\. Today's Plan & Actual \(\/tasks\/today\)/i)).toBeInTheDocument();

    // Check FAQs tab documents Tasks vs Today
    const faqTab = screen.getByRole('button', { name: /Frequently Asked Questions/i });
    await user.click(faqTab);
    expect(screen.getByText(/What is the difference between Tasks and Today's Plan vs\. Actual\?/i)).toBeInTheDocument();
  });

  it('documents modern UI features including faceted filters, batch dock, and view persistence in task guide', () => {
    render(<HelpPage />);

    expect(screen.getByText(/Faceted Filter Pills & Keyboard Focus \(\/\):/i)).toBeInTheDocument();
    expect(screen.getByText(/Floating Batch Dock & Bulk Triage:/i)).toBeInTheDocument();
    expect(screen.getByText(/List vs\. Board View Persistence:/i)).toBeInTheDocument();
    expect(screen.getByText(/Desktop Popovers & Mobile Bottom Action Sheets:/i)).toBeInTheDocument();
  });

  it('allows switching to the Shortcuts & Power Tools tab and displays shortcuts reference', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const shortcutsTab = screen.getByRole('button', { name: /Shortcuts & Power Tools/i });
    expect(shortcutsTab).toBeInTheDocument();
    await user.click(shortcutsTab);

    expect(screen.getByText(/Keyboard Shortcuts & Power Tools Guide/i)).toBeInTheDocument();
    expect(screen.getByText(/Global Keyboard Shortcuts/i)).toBeInTheDocument();
    expect(screen.getByText(/Spotlight Command Palette \(⌘K\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Toggle Sidebar Rail/i)).toBeInTheDocument();
    expect(screen.getByText(/Focus Filter Search/i)).toBeInTheDocument();
    expect(screen.getByText(/Slide-Over Task Drawer/i)).toBeInTheDocument();
    expect(screen.getByText(/Mobile Bottom Action Sheets/i)).toBeInTheDocument();
    expect(screen.getByText(/Widescreen & Ultrawide Canvas/i)).toBeInTheDocument();
    expect(screen.getByText(/Mobile-First Data Table Cards/i)).toBeInTheDocument();
  });

  it('documents dedicated shift editor in Admin Controls tab', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const adminTab = screen.getByRole('button', { name: /Company Admin Controls/i });
    await user.click(adminTab);

    expect(screen.getByText(/Dedicated Shift & Break Editor/i)).toBeInTheDocument();
  });

  it('documents UI upgrades in FAQs including Command Palette, Sidebar rail, and Mobile Sheets', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const faqTab = screen.getByRole('button', { name: /Frequently Asked Questions/i });
    await user.click(faqTab);

    expect(screen.getByText(/How do I use the Spotlight Command Palette \(Cmd\+K \/ Ctrl\+K\)\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How do I collapse the Sidebar to gain more widescreen workspace \(Cmd\+B\)\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Does TeamManager remember if I prefer List view or Board view\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How do Faceted Filter Pills and Floating Bulk Actions work\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How do mobile Bottom Action Sheets work on phones and tablets\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How does Widescreen & Ultrawide Display Mode work on monitors\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How do data tables adapt on mobile devices \(< 640px\)\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How do I edit Shift Hours and Lunch Break durations for staff\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How does the System Auto Dark\/Light theme work\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How are task durations and team utilisation hours displayed\?/i)).toBeInTheDocument();
    expect(screen.getByText(/How does Configurable Skills and the Smart Assignee Suggester work\?/i)).toBeInTheDocument();
  });

  it('documents human-friendly duration and utilisation hours reporting in Workload guide', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const workloadTab = screen.getByRole('button', { name: /Workload & Capacity/i });
    await user.click(workloadTab);

    expect(screen.getByText(/Human-Friendly Duration & Utilisation Hours Reporting/i)).toBeInTheDocument();
    expect(screen.getByText(/Clean 1-Decimal Utilisation:/i)).toBeInTheDocument();
    expect(screen.getByText(/Rich Dual Tooltips:/i)).toBeInTheDocument();
  });

  it('documents skills management in Admin Controls and Task Management guides', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    // In Tasks guide:
    expect(screen.getByText(/Required Skills & Smart Assignee Recommendations:/i)).toBeInTheDocument();

    // In Admin Controls:
    const adminTab = screen.getByRole('button', { name: /Company Admin Controls/i });
    await user.click(adminTab);
    expect(screen.getByText(/Skills & Qualifications Management/i)).toBeInTheDocument();
  });

  it('typing into the search bar displays dedicated search results aggregating guides and FAQs', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const searchInput = screen.getByPlaceholderText(/Search guides, leave management/i);
    await user.type(searchInput, 'reallocation');

    // Should display search results header
    expect(screen.getByText(/Results for “reallocation”/i)).toBeInTheDocument();

    // Should find matching documentation guide(s)
    expect(screen.getByText('Bulk Task Reallocation')).toBeInTheDocument();
    expect(screen.getAllByText('Annual Leave & Coverage').length).toBeGreaterThanOrEqual(2);

    // Should also find matching FAQ(s)
    expect(screen.getByText(/How does Task Reallocation and handing tasks back to the team pool work\?/i)).toBeInTheDocument();
  });

  it('allows opening a guide section directly from search results and clears query', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const searchInput = screen.getByPlaceholderText(/Search guides, leave management/i);
    await user.type(searchInput, 'shift');

    expect(screen.getByText('Dedicated Shift & Break Editor')).toBeInTheDocument();

    const openGuideBtn = screen.getByRole('button', { name: /Open guide section/i });
    await user.click(openGuideBtn);

    // Search input should be cleared
    expect(searchInput).toHaveValue('');

    // Active tab should now show Company Admin Controls content with dedicated shift editor
    expect(screen.getByText(/Dedicated Shift & Break Editor/i)).toBeInTheDocument();
  });

  it('displays empty state with clear button when no results match', async () => {
    const user = userEvent.setup();
    render(<HelpPage />);

    const searchInput = screen.getByPlaceholderText(/Search guides, leave management/i);
    await user.type(searchInput, 'xyznonexistentterm123');

    expect(screen.getByText(/No matching results/i)).toBeInTheDocument();
    expect(screen.getByText(/No matching questions or guides found for “xyznonexistentterm123”/i)).toBeInTheDocument();

    const clearBtn = screen.getByLabelText(/Clear search/i);
    await user.click(clearBtn);

    expect(searchInput).toHaveValue('');
    expect(screen.getByText('How to Create a Task')).toBeInTheDocument();
  });

  it('verifies TODO feedback form has been completely removed', () => {
    render(<HelpPage />);

    // Feedback enquiry form and TODO text must not exist anywhere
    expect(screen.queryByText(/Still have questions or feedback\?/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/TODO/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit Support Inquiry/i })).not.toBeInTheDocument();
  });
});


