import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

// Load .env and .env.local
const envFiles = ['.env', '.env.local'];
for (const file of envFiles) {
  const fullPath = path.resolve(process.cwd(), file);
  if (fs.existsSync(fullPath)) {
    const content = fs.readFileSync(fullPath, 'utf-8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

const db = new PrismaClient();

async function main() {
  console.log('Seeding rich demo data into organisation...');

  // 1. Company
  let company = await db.company.findFirst({
    where: { name: 'Logistics Group HQ' },
  });
  if (!company) {
    company = await db.company.create({
      data: { name: 'Logistics Group HQ' },
    });
  }

  // 2. Sites
  let siteNorth = await db.site.findFirst({
    where: { name: 'North Distribution Hub', companyId: company.id },
  });
  if (!siteNorth) {
    siteNorth = await db.site.create({
      data: { name: 'North Distribution Hub', companyId: company.id },
    });
  }

  let siteSouth = await db.site.findFirst({
    where: { name: 'South Logistics Depot', companyId: company.id },
  });
  if (!siteSouth) {
    siteSouth = await db.site.create({
      data: { name: 'South Logistics Depot', companyId: company.id },
    });
  }

  // 3. Categories & Processes
  const categoriesData = [
    { name: 'Inventory Intake' },
    { name: 'Quality Control' },
    { name: 'Order Dispatch' },
    { name: 'Preventative Maintenance' },
    { name: 'Health & Safety' },
    { name: 'Expedited Freight' },
  ];

  const categoryMap: Record<string, any> = {};
  for (const cat of categoriesData) {
    let existing = await db.category.findFirst({
      where: { name: cat.name, companyId: company.id },
    });
    if (!existing) {
      existing = await db.category.create({
        data: {
          name: cat.name,
          companyId: company.id,
          siteId: siteNorth.id,
        },
      });
    }
    categoryMap[cat.name] = existing;
  }

  const processesData = [
    { name: 'Standard Receiving SOP' },
    { name: 'Pallet Inspection Process' },
    { name: 'End-of-Day Dispatch Checklist' },
    { name: 'Heavy Machinery Safety Check' },
  ];

  const processMap: Record<string, any> = {};
  for (const proc of processesData) {
    let existing = await db.process.findFirst({
      where: { name: proc.name, companyId: company.id },
    });
    if (!existing) {
      existing = await db.process.create({
        data: {
          name: proc.name,
          companyId: company.id,
          siteId: siteNorth.id,
        },
      });
    }
    processMap[proc.name] = existing;
  }

  // 4. Users
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@logistics.demo';
  const usersData = [
    {
      email: adminEmail,
      name: 'Alex Morgan',
      role: 'SUPER_ADMIN',
      shiftStart: '08:30',
      shiftEnd: '17:00',
      hoursPerWeek: 40,
    },
    {
      email: 'sarah.jenkins@logistics.demo',
      name: 'Sarah Jenkins',
      role: 'MANAGER',
      shiftStart: '08:00',
      shiftEnd: '16:30',
      hoursPerWeek: 37.5,
    },
    {
      email: 'marcus.vance@logistics.demo',
      name: 'Marcus Vance',
      role: 'MANAGER',
      shiftStart: '09:00',
      shiftEnd: '17:30',
      hoursPerWeek: 37.5,
    },
    {
      email: 'elena.rostova@logistics.demo',
      name: 'Elena Rostova',
      role: 'STAFF',
      shiftStart: '07:30',
      shiftEnd: '16:00',
      hoursPerWeek: 40,
    },
    {
      email: 'david.kim@logistics.demo',
      name: 'David Kim',
      role: 'STAFF',
      shiftStart: '08:00',
      shiftEnd: '16:30',
      hoursPerWeek: 37.5,
    },
    {
      email: 'james.wilson@logistics.demo',
      name: 'James Wilson',
      role: 'STAFF',
      shiftStart: '07:00',
      shiftEnd: '15:30',
      hoursPerWeek: 40,
    },
    {
      email: 'olivia.chen@logistics.demo',
      name: 'Olivia Chen',
      role: 'STAFF',
      shiftStart: '08:30',
      shiftEnd: '17:00',
      hoursPerWeek: 37.5,
    },
    {
      email: 'alex.morgan@logistics.demo',
      name: 'Alex Morgan',
      role: 'STAFF',
      shiftStart: '09:30',
      shiftEnd: '18:00',
      hoursPerWeek: 37.5,
    },
    {
      email: 'samira.khan@logistics.demo',
      name: 'Samira Khan',
      role: 'STAFF',
      shiftStart: '08:00',
      shiftEnd: '16:30',
      hoursPerWeek: 37.5,
    },
  ];

  const userMap: Record<string, any> = {};
  for (const u of usersData) {
    const user = await db.user.upsert({
      where: {
        email_companyId: {
          email: u.email,
          companyId: company.id,
        },
      },
      update: {
        name: u.name,
        role: u.role,
        companyId: company.id,
        siteId: siteNorth.id,
        isAuthorised: true,
        shiftStart: u.shiftStart,
        shiftEnd: u.shiftEnd,
        hoursPerWeek: u.hoursPerWeek,
      },
      create: {
        email: u.email,
        name: u.name,
        role: u.role,
        companyId: company.id,
        siteId: siteNorth.id,
        isAuthorised: true,
        shiftStart: u.shiftStart,
        shiftEnd: u.shiftEnd,
        workingDays: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
        hoursPerWeek: u.hoursPerWeek,
      },
    });

    await db.companyMember.upsert({
      where: {
        userId_companyId: {
          userId: user.id,
          companyId: company.id,
        },
      },
      update: {
        role: u.role,
        isAuthorised: true,
        hoursPerWeek: u.hoursPerWeek,
      },
      create: {
        userId: user.id,
        companyId: company.id,
        role: u.role,
        isAuthorised: true,
        hoursPerWeek: u.hoursPerWeek,
      },
    });

    userMap[u.email] = user;
  }

  // 5. Teams
  const teamsData = [
    {
      name: 'Inbound Logistics & Receiving',
      managerEmail: 'sarah.jenkins@logistics.demo',
      members: [
        adminEmail,
        'sarah.jenkins@logistics.demo',
        'elena.rostova@logistics.demo',
        'james.wilson@logistics.demo',
        'samira.khan@logistics.demo',
      ],
    },
    {
      name: 'Fulfilment & Dispatch',
      managerEmail: 'marcus.vance@logistics.demo',
      members: [
        'marcus.vance@logistics.demo',
        'alex.morgan@logistics.demo',
        'olivia.chen@logistics.demo',
      ],
    },
    {
      name: 'Fleet & Machinery Maintenance',
      managerEmail: 'sarah.jenkins@logistics.demo',
      members: [
        'sarah.jenkins@logistics.demo',
        'david.kim@logistics.demo',
        'james.wilson@logistics.demo',
      ],
    },
  ];

  const teamMap: Record<string, any> = {};
  for (const t of teamsData) {
    let team = await db.team.findFirst({
      where: { name: t.name, companyId: company.id },
    });

    const mgr = userMap[t.managerEmail];

    if (!team) {
      team = await db.team.create({
        data: {
          name: t.name,
          companyId: company.id,
          siteId: siteNorth.id,
        },
      });
    }

    if (mgr) {
      await db.teamMember.upsert({
        where: {
          userId_teamId: {
            userId: mgr.id,
            teamId: team.id,
          },
        },
        update: { isLeader: true },
        create: {
          userId: mgr.id,
          teamId: team.id,
          isLeader: true,
        },
      });
    }

    // Add members
    for (const memEmail of t.members) {
      const memUser = userMap[memEmail];
      if (memUser) {
        const existingMem = await db.teamMember.findUnique({
          where: {
            userId_teamId: {
              userId: memUser.id,
              teamId: team.id,
            },
          },
        });
        if (!existingMem) {
          await db.teamMember.create({
            data: {
              userId: memUser.id,
              teamId: team.id,
            },
          });
        }
      }
    }

    teamMap[t.name] = team;
  }

  // 6. Tasks
  const adminUser = userMap[adminEmail];
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 16, 0, 0);
  const nextWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5, 15, 0, 0);

  const tasksData = [
    {
      title: 'Unload Container Freight #4092',
      description: 'Check seal integrity and unload 24 pallets of raw electronics components from Bay 4.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      teamName: 'Inbound Logistics & Receiving',
      assigneeEmail: 'james.wilson@logistics.demo',
      category: 'Inventory Intake',
      process: 'Standard Receiving SOP',
      estimatedHours: 3.5,
      dueDate: today,
    },
    {
      title: 'Inspect High-Value Silicon Wafer Pallets',
      description: 'Perform optical quality inspection and log batch serials in Sector A cage.',
      status: 'NOT_STARTED',
      priority: 'URGENT',
      teamName: 'Inbound Logistics & Receiving',
      assigneeEmail: 'elena.rostova@logistics.demo',
      category: 'Quality Control',
      process: 'Pallet Inspection Process',
      estimatedHours: 2.0,
      dueDate: today,
    },
    {
      title: 'Inventory Reconciliation - Zone 3 Racks',
      description: 'Audit barcode scanners against ERP physical stock counts for Zone 3 aisles 12 to 24.',
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      teamName: 'Inbound Logistics & Receiving',
      assigneeEmail: 'samira.khan@logistics.demo',
      category: 'Inventory Intake',
      estimatedHours: 4.0,
      dueDate: tomorrow,
    },
    {
      title: 'Dispatch Expedited Medical Freight #992',
      description: 'Prepare temperature-controlled packaging and verify courier airway bills for urgent hospital delivery.',
      status: 'NOT_STARTED',
      priority: 'URGENT',
      teamName: 'Fulfilment & Dispatch',
      assigneeEmail: 'alex.morgan@logistics.demo',
      category: 'Expedited Freight',
      process: 'End-of-Day Dispatch Checklist',
      estimatedHours: 2.5,
      dueDate: today,
    },
    {
      title: 'Cross-Dock Batch Packaging - Order #7710',
      description: 'Package, weigh, and generate shipping manifest for 180 outbound parcels.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      teamName: 'Fulfilment & Dispatch',
      assigneeEmail: 'olivia.chen@logistics.demo',
      category: 'Order Dispatch',
      estimatedHours: 3.0,
      dueDate: tomorrow,
    },
    {
      title: 'Daily Outbound Courier Manifest Verification',
      description: 'Sign off on driver handover manifests and upload signed bills of lading.',
      status: 'COMPLETE',
      priority: 'MEDIUM',
      teamName: 'Fulfilment & Dispatch',
      assigneeEmail: 'marcus.vance@logistics.demo',
      category: 'Order Dispatch',
      estimatedHours: 1.5,
      dueDate: today,
    },
    {
      title: 'Forklift #3 Hydraulic Pressure Drop Diagnosis',
      description: 'Investigate slow lifting speed reported on Toyota Electric Forklift #3 in Bay 2.',
      status: 'SUPPORT_REQUIRED',
      priority: 'URGENT',
      teamName: 'Fleet & Machinery Maintenance',
      assigneeEmail: 'david.kim@logistics.demo',
      category: 'Preventative Maintenance',
      process: 'Heavy Machinery Safety Check',
      estimatedHours: 3.0,
      dueDate: today,
    },
    {
      title: 'Quarterly Conveyor Belt Motor Greasing',
      description: 'Lubricate drive rollers and check emergency stop sensors along line 1 and line 2.',
      status: 'NOT_STARTED',
      priority: 'MEDIUM',
      teamName: 'Fleet & Machinery Maintenance',
      assigneeEmail: 'james.wilson@logistics.demo',
      category: 'Preventative Maintenance',
      estimatedHours: 4.5,
      dueDate: nextWeek,
    },
    {
      title: 'Health & Safety Fire Exit Clearance Check',
      description: 'Walk all staging lanes and ensure emergency exits are clear of empty wooden pallets.',
      status: 'COMPLETE',
      priority: 'LOW',
      teamName: 'Inbound Logistics & Receiving',
      assigneeEmail: 'sarah.jenkins@logistics.demo',
      category: 'Health & Safety',
      estimatedHours: 1.0,
      dueDate: today,
    },
  ];

  const taskMap: Record<string, any> = {};
  for (const t of tasksData) {
    const team = teamMap[t.teamName];
    const assignee = userMap[t.assigneeEmail];
    const cat = categoryMap[t.category];
    const proc = t.process ? processMap[t.process] : null;

    let task = await db.task.findFirst({
      where: { title: t.title, companyId: company.id },
    });

    if (!task && team && assignee) {
      task = await db.task.create({
        data: {
          title: t.title,
          description: t.description,
          status: t.status,
          priority: t.priority,
          teamId: team.id,
          assignedToId: assignee.id,
          createdById: adminUser ? adminUser.id : assignee.id,
          companyId: company.id,
          categoryId: cat ? cat.id : null,
          processId: proc ? proc.id : null,
          estimatedHours: t.estimatedHours,
          dueDate: t.dueDate,
          isRecurring: false,
          recurrencePattern: 'NONE',
        },
      });
    }

    taskMap[t.title] = task;
  }

  // 7. Team Messages (Channels Chat Feed)
  const inboundTeam = teamMap['Inbound Logistics & Receiving'];
  const dispatchTeam = teamMap['Fulfilment & Dispatch'];
  const fleetTeam = teamMap['Fleet & Machinery Maintenance'];

  const sarah = userMap['sarah.jenkins@logistics.demo'];
  const marcus = userMap['marcus.vance@logistics.demo'];
  const elena = userMap['elena.rostova@logistics.demo'];
  const alex = userMap['alex.morgan@logistics.demo'];
  const david = userMap['david.kim@logistics.demo'];
  const james = userMap['james.wilson@logistics.demo'];

  const freightTask = taskMap['Unload Container Freight #4092'];
  const medTask = taskMap['Dispatch Expedited Medical Freight #992'];
  const forkliftTask = taskMap['Forklift #3 Hydraulic Pressure Drop Diagnosis'];

  if (inboundTeam && sarah && elena && james) {
    const inboundMsgs = [
      {
        userId: sarah.id,
        content: `Morning team! Container freight has arrived at Bay 4. @[User:${elena.name}](${elena.id}) please coordinate with @[User:${james.name}](${james.id}).`,
      },
      {
        userId: elena.id,
        content: `On it! We have logged #[Task:${freightTask?.title || 'Unload Container Freight #4092'}](${freightTask?.id || ''}) and started unloading.`,
      },
      {
        userId: james.id,
        content: `Pallets 1 through 12 are staged in Sector A. All seals intact!`,
      },
    ];

    for (const msg of inboundMsgs) {
      await db.teamMessage.create({
        data: {
          teamId: inboundTeam.id,
          userId: msg.userId,
          content: msg.content,
        },
      });
    }
  }

  if (dispatchTeam && marcus && alex) {
    const dispatchMsgs = [
      {
        userId: marcus.id,
        content: `Attention @[User:${alex.name}](${alex.id}): The priority shipment #[Task:${medTask?.title || 'Dispatch Expedited Medical Freight #992'}](${medTask?.id || ''}) is scheduled for 16:00 pickup.`,
      },
      {
        userId: alex.id,
        content: `Got it @[User:${marcus.name}](${marcus.id})! Packaging is pre-cooled and airway bills are ready.`,
      },
    ];

    for (const msg of dispatchMsgs) {
      await db.teamMessage.create({
        data: {
          teamId: dispatchTeam.id,
          userId: msg.userId,
          content: msg.content,
        },
      });
    }
  }

  if (fleetTeam && david && sarah) {
    const fleetMsgs = [
      {
        userId: david.id,
        content: `Heads up @[User:${sarah.name}](${sarah.id}): Flagged #[Task:${forkliftTask?.title || 'Forklift #3 Hydraulic Pressure Drop Diagnosis'}](${forkliftTask?.id || ''}) as SUPPORT_REQUIRED. Valve seal needs replacement.`,
      },
      {
        userId: sarah.id,
        content: `Thanks for the prompt diagnosis David. Replacement part is already ordered for tomorrow morning.`,
      },
    ];

    for (const msg of fleetMsgs) {
      await db.teamMessage.create({
        data: {
          teamId: fleetTeam.id,
          userId: msg.userId,
          content: msg.content,
        },
      });
    }
  }

  // 8. Notifications for Admin
  if (adminUser) {
    const notifications = [
      {
        userId: adminUser.id,
        type: 'MENTION',
        message: 'Elena Rostova mentioned a container freight task in #Inbound Logistics & Receiving',
        relatedTeamId: inboundTeam?.id,
        relatedTaskId: freightTask?.id,
      },
      {
        userId: adminUser.id,
        type: 'SUPPORT_REQUIRED',
        message: 'David Kim marked Forklift #3 Hydraulic Pressure Drop as Support Required',
        relatedTeamId: fleetTeam?.id,
        relatedTaskId: forkliftTask?.id,
      },
    ];

    for (const n of notifications) {
      await db.notification.create({
        data: {
          userId: n.userId,
          type: n.type,
          message: n.message,
          relatedTeamId: n.relatedTeamId,
          relatedTaskId: n.relatedTaskId,
          isRead: false,
        },
      });
    }
  }

  console.log('\nSuccessfully seeded demo data:');
  console.log('✓ 1 Multi-Tenant Organisation (Logistics Group HQ)');
  console.log('✓ 2 Operational Sites (North Distribution Hub & South Logistics Depot)');
  console.log('✓ 9 Users with diverse roles (Super Admin, Managers, Team Leaders, Staff)');
  console.log('✓ 3 Operational Teams with full rosters (Inbound, Dispatch, Maintenance)');
  console.log('✓ 6 Workflow Categories & Standard Operating Procedures');
  console.log('✓ 9 Diverse Tasks spanning all priorities, statuses, and workload hours');
  console.log('✓ Active Team Channel chats with @User and #Task mentions');
  console.log('✓ In-app notifications linking to channels and tasks');
}

main()
  .catch((e) => {
    console.error('Error seeding demo data:', e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
