import bcrypt from 'bcryptjs';
import { PrismaClient, Role, JobStatus, ApplicationStage, ResumeProcessingStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function generateHash(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function seed() {
  console.log('🌱 Starting seed process...\n');

  try {
    // Seed Organisations
    console.log('📦 Seeding organisations...');
    const organisationData = [
      {
        name: 'Acme Technologies',
        timezone: 'America/New_York',
        staleThresholdDays: 5
      },
      {
        name: 'Bright Labs',
        timezone: 'Europe/London',
        staleThresholdDays: 5
      }
    ];

    const organisationMap = new Map<string, string>();
    for (const org of organisationData) {
      const created = await prisma.organisation.create({ data: org });
      organisationMap.set(org.name, created.id);
      console.log(`✅ Created organisation: ${org.name}`);
    }

    // Seed Users
    console.log('\n👤 Seeding users...');
    const basePassword = await generateHash('password123');

    const userData = [
      // Acme Technologies users
      { organisationId: organisationMap.get('Acme Technologies')!, fullName: 'Acme Admin', email: 'admin@acme.test', role: Role.admin, timezone: 'America/New_York' },
      { organisationId: organisationMap.get('Acme Technologies')!, fullName: 'Acme Recruiter', email: 'recruiter@acme.test', role: Role.recruiter, timezone: 'America/New_York' },
      { organisationId: organisationMap.get('Acme Technologies')!, fullName: 'Acme Interviewer', email: 'interviewer@acme.test', role: Role.interviewer, timezone: 'America/New_York' },
      // Bright Labs users
      { organisationId: organisationMap.get('Bright Labs')!, fullName: 'Bright Admin', email: 'admin@bright.test', role: Role.admin, timezone: 'Europe/London' },
      { organisationId: organisationMap.get('Bright Labs')!, fullName: 'Bright Recruiter', email: 'recruiter@bright.test', role: Role.recruiter, timezone: 'Europe/London' },
      { organisationId: organisationMap.get('Bright Labs')!, fullName: 'Bright Interviewer', email: 'interviewer@bright.test', role: Role.interviewer, timezone: 'Europe/London' }
    ];

    const userMap = new Map<string, string>();
    for (const user of userData) {
      const created = await prisma.user.create({ data: { ...user, passwordHash: basePassword } });
      userMap.set(user.email, created.id);
      console.log(`✅ Created user: ${user.fullName} (${user.email})`);
    }

    // Seed Jobs
    console.log('\n💼 Seeding jobs...');
    const jobData: Array<{ id: string; organisationId: string; title: string }> = [];
    const orgNames = Array.from(organisationMap.keys());
    
    const jobTitles: Record<string, string[]> = {
      'Acme Technologies': ['Backend Developer', 'Frontend Developer', 'QA Engineer'],
      'Bright Labs': ['Software Engineer', 'Product Designer', 'Sales Executive']
    };

    for (const orgName of orgNames) {
      const organisationId = organisationMap.get(orgName)!;
      const titles = jobTitles[orgName];
      
      for (const title of titles) {
        const created = await prisma.job.create({
          data: {
            organisationId,
            title,
            department: title.includes('Developer') ? 'Engineering' : 
                         title.includes('Designer') ? 'Product' : 'Sales',
            jobFamily: title.includes('Developer') ? 'Engineering' : 
                       title.includes('Designer') ? 'Design' : 'Sales',
            status: JobStatus.open
          }
        });
        jobData.push(created);
        console.log(`✅ Created job: ${title} at ${orgName}`);
      }
    }

    // Sample Application Data
    console.log('\n📄 Seeding applications...');

    const sampleApplications = [
      // Acme Technologies - Applied, Screening, Interview, Offer, Hired
      { organisationName: 'Acme Technologies', jobTitle: 'Backend Developer', candidateName: 'Alice Johnson', email: 'alice@example.com', phone: '+1-555-0101', currentStage: ApplicationStage.applied, createdAt: new Date('2024-01-15'), stageChangedAt: new Date('2024-01-15') },
      // Acme Technologies - Screening, Interview, Rejected
      { organisationName: 'Acme Technologies', jobTitle: 'Frontend Developer', candidateName: 'Bob Smith', email: 'bob@example.com', phone: '+1-555-0102', currentStage: ApplicationStage.screening, createdAt: new Date('2024-01-10'), stageChangedAt: new Date('2024-01-10') },
      // Acme Technologies - Interview, Stale
      { organisationName: 'Acme Technologies', jobTitle: 'Backend Developer', candidateName: 'Charlie Brown', email: 'charlie@example.com', phone: '+1-555-0103', currentStage: ApplicationStage.interview, createdAt: new Date('2024-01-05'), stageChangedAt: new Date('2024-01-08') },
      // Bright Labs - Applied, Offer, Rejected
      { organisationName: 'Bright Labs', jobTitle: 'Software Engineer', candidateName: 'Diana Prince', email: 'diana@example.com', phone: '+44-20-1111', currentStage: ApplicationStage.applied, createdAt: new Date('2024-01-12'), stageChangedAt: new Date('2024-01-12') },
      // Sample stale application
      { organisationName: 'Acme Technologies', jobTitle: 'QA Engineer', candidateName: 'Evan Wright', email: 'evan@example.com', phone: '+1-555-0104', currentStage: ApplicationStage.interview, createdAt: new Date('2024-01-01'), stageChangedAt: new Date('2024-01-03') }
    ];

    const applicationMap = new Map<string, string>();
    const applicationOrganisationMap = new Map<string, string>();
    for (const app of sampleApplications) {
      const organisationId = organisationMap.get(app.organisationName)!;
      const job = jobData.find((entry) => entry.organisationId === organisationId && entry.title === app.jobTitle);
      if (!job) continue;

      // Create candidate
      const candidate = await prisma.candidate.create({
        data: {
          organisationId,
          fullName: app.candidateName,
          email: app.email,
          phone: app.phone,
          skills: ['Development', 'Testing', 'Debugging'],
          jobFamily: 'Engineering',
          extractionConfidence: { fullName: 0.95, email: 0.98, phone: 0.92, skills: 0.88, jobFamily: 0.90 },
          resumeProcessingStatus: ResumeProcessingStatus.completed
        }
      });

      // Create application
      const ownerRecruiterId = userMap.get(app.organisationName === 'Acme Technologies' ? 'recruiter@acme.test' : 'recruiter@bright.test')!;
      const appCreated = await prisma.application.create({
        data: {
          organisationId,
          candidateId: candidate.id,
          jobId: job.id,
          ownerRecruiterId,
          currentStage: app.currentStage,
          stageChangedAt: app.stageChangedAt,
          createdAt: app.createdAt,
          updatedAt: app.createdAt
        }
      });
      applicationMap.set(app.email, appCreated.id);
      applicationOrganisationMap.set(app.email, organisationId);

      // Add stage history
      await prisma.applicationStageHistory.create({
        data: {
          organisationId,
          applicationId: appCreated.id,
          newStage: app.currentStage,
          changedBy: ownerRecruiterId,
          createdAt: app.stageChangedAt
        }
      });

      console.log(`✅ Created application: ${app.candidateName} - ${job.title}`);
    }

    // Seed interview assignments
    console.log('\n📋 Seeding interview assignments...');
    for (let i = 0; i < 3; i++) {
      const applicationId = Array.from(applicationMap.values())[i];
      if (applicationId) {
        const interviewerId = userMap.get('interviewer@acme.test')!;
        
        await prisma.interviewAssignment.create({
          data: {
            organisationId: organisationMap.get('Acme Technologies')!,
            applicationId,
            interviewerId,
            assignedBy: userMap.get('recruiter@acme.test')!,
            assignedAt: new Date()
          }
        });
        console.log(`✅ Assigned interviewer to application ${i + 1}`);
      }
    }

    // Seed feedback
    console.log('\n📝 Seeding feedback...');
    const feedbackApplications = [0, 1]; // Sample applications with feedback
    for (const appIndex of feedbackApplications) {
      const applicationId = Array.from(applicationMap.values())[appIndex];
      if (applicationId) {
        const interviewerId = userMap.get('interviewer@acme.test')!;
        
        await prisma.feedback.create({
          data: {
            organisationId: organisationMap.get('Acme Technologies')!,
            applicationId,
            interviewerId,
            score: 4,
            notes: 'Strong technical skills and good communication. Recommended for next round.',
            submittedAt: new Date()
          }
        });
        console.log(`✅ Added feedback for application ${appIndex + 1}`);
      }
    }

    // Seed audit logs  
    console.log('\n📊 Seeding audit logs...');
    for (const [email, applicationId] of applicationMap.entries()) {
      await prisma.auditLog.create({
        data: {
          organisationId: applicationOrganisationMap.get(email)!,
          applicationId,
          actorUserId: userMap.get(applicationOrganisationMap.get(email) === organisationMap.get('Acme Technologies') ? 'recruiter@acme.test' : 'recruiter@bright.test')!,
          action: 'application_created',
          newValue: { applicationId, candidateEmail: email, stage: 'applied' },
          createdAt: new Date()
        }
      });
    }

    // Seed webhooks
    console.log('\n🔗 Seeding webhooks...');
    await prisma.webhook.create({
      data: {
        organisationId: organisationMap.get('Acme Technologies')!,
        url: 'https://example.com/webhook',
        events: ['application.stage_changed', 'application.hired'],
        isActive: true
      }
    });
    await prisma.webhook.create({
      data: {
        organisationId: organisationMap.get('Bright Labs')!,
        url: 'https://example.com/webhook',
        events: ['application.stage_changed'],
        isActive: true
      }
    });
    console.log('✅ Created webhooks for both organisations');

    console.log('\n🎉 Seed process completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`  - Organisations: ${organisationData.length}`);
    console.log(`  - Users: ${userData.length}`);
    console.log(`  - Jobs: ${jobData.length}`);
    console.log(`  - Applications: ${sampleApplications.length}`);
    console.log(`  - Interview Assignments: 3`);
    console.log(`  - Feedback records: ${feedbackApplications.length}`);
    console.log(`  - Audit Logs: ${Array.from(applicationMap.values()).length}`);
    console.log(`  - Webhooks: 2`);

    console.log('\n🔑 Demo Credentials:');
    console.log('\nAcme Technologies:');
    console.log('  Admin: admin@acme.test / password123');
    console.log('  Recruiter: recruiter@acme.test / password123');
    console.log('  Interviewer: interviewer@acme.test / password123');
    console.log('\nBright Labs:');
    console.log('  Admin: admin@bright.test / password123');
    console.log('  Recruiter: recruiter@bright.test / password123');
    console.log('  Interviewer: interviewer@bright.test / password123');

  } catch (error) {
    console.error('❌ Seed process failed:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
  });
}
