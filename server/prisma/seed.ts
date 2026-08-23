import { PrismaClient, Role, MedicationFrequency } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...');

  // 1. Enforce partial unique index for active slots
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS unique_active_doctor_slot 
    ON "Appointment" ("doctorId", "appointmentDate", "startTime") 
    WHERE status IN ('HELD', 'BOOKED');
  `);
  console.log('✅ Applied partial unique index for double-booking prevention');

  // Clean existing records in development (respecting foreign key order)
  await prisma.notification.deleteMany({});
  await prisma.calendarEvent.deleteMany({});
  await prisma.calendarConnection.deleteMany({});
  await prisma.postVisitSummary.deleteMany({});
  await prisma.medication.deleteMany({});
  await prisma.prescription.deleteMany({});
  await prisma.visitNote.deleteMany({});
  await prisma.preVisitSummary.deleteMany({});
  await prisma.symptomSubmission.deleteMany({});
  await prisma.appointment.deleteMany({});
  await prisma.doctorLeave.deleteMany({});
  await prisma.doctorWorkingHour.deleteMany({});
  await prisma.patientProfile.deleteMany({});
  await prisma.doctorProfile.deleteMany({});
  await prisma.user.deleteMany({});

  const passwordHash = await bcrypt.hash('Password@123', 10);
  const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
  const doctorPasswordHash = await bcrypt.hash('Doctor@123', 10);
  const patientPasswordHash = await bcrypt.hash('Patient@123', 10);

  // 2. Create Admin User
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@healthmonitor.com',
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
    },
  });
  console.log(`👤 Admin created: ${adminUser.email}`);

  // 3. Create Doctors
  const doctorsData = [
    {
      email: 'sarah.jenkins@healthmonitor.com',
      name: 'Dr. Sarah Jenkins',
      specialization: 'Cardiology',
      bio: 'Board-certified cardiologist specializing in preventive cardiology, hypertension, and cardiovascular health management with 12+ years clinical experience.',
      slotDurationMinutes: 30,
      workingHours: [1, 2, 3, 4, 5], // Monday - Friday
      startTime: '09:00',
      endTime: '17:00',
    },
    {
      email: 'michael.chang@healthmonitor.com',
      name: 'Dr. Michael Chang',
      specialization: 'Dermatology',
      bio: 'Clinical dermatologist with expertise in acne treatment, psoriasis, eczema management, and comprehensive dermatological care.',
      slotDurationMinutes: 30,
      workingHours: [1, 2, 3, 4, 5], // Monday - Friday
      startTime: '10:00',
      endTime: '18:00',
    },
    {
      email: 'emily.rodriguez@healthmonitor.com',
      name: 'Dr. Emily Rodriguez',
      specialization: 'General Medicine',
      bio: 'Primary care physician providing compassionate whole-patient care, acute infection treatment, and chronic disease prevention.',
      slotDurationMinutes: 30,
      workingHours: [1, 2, 3, 4, 5], // Monday - Friday
      startTime: '08:00',
      endTime: '16:00',
    },
  ];

  const createdDoctors = [];

  for (const doc of doctorsData) {
    const user = await prisma.user.create({
      data: {
        email: doc.email,
        passwordHash: doctorPasswordHash,
        role: Role.DOCTOR,
        doctorProfile: {
          create: {
            name: doc.name,
            specialization: doc.specialization,
            bio: doc.bio,
            slotDurationMinutes: doc.slotDurationMinutes,
          },
        },
      },
      include: {
        doctorProfile: true,
      },
    });

    if (user.doctorProfile) {
      createdDoctors.push(user.doctorProfile);

      // Create working hours for Monday through Friday
      for (const day of doc.workingHours) {
        await prisma.doctorWorkingHour.create({
          data: {
            doctorId: user.doctorProfile.id,
            dayOfWeek: day,
            startTime: doc.startTime,
            endTime: doc.endTime,
          },
        });
      }
    }
    console.log(`🩺 Doctor created: ${doc.name} (${doc.specialization})`);
  }

  // 4. Create Patients
  const patientsData = [
    {
      email: 'patient.john@example.com',
      name: 'John Doe',
      phone: '+1 (555) 234-5678',
      dateOfBirth: new Date('1990-05-15'),
      gender: 'Male',
    },
    {
      email: 'patient.alice@example.com',
      name: 'Alice Smith',
      phone: '+1 (555) 876-5432',
      dateOfBirth: new Date('1988-11-20'),
      gender: 'Female',
    },
  ];

  const createdPatients = [];

  for (const pat of patientsData) {
    const user = await prisma.user.create({
      data: {
        email: pat.email,
        passwordHash: patientPasswordHash,
        role: Role.PATIENT,
        patientProfile: {
          create: {
            name: pat.name,
            phone: pat.phone,
            dateOfBirth: pat.dateOfBirth,
            gender: pat.gender,
          },
        },
      },
      include: {
        patientProfile: true,
      },
    });

    if (user.patientProfile) {
      createdPatients.push(user.patientProfile);
    }
    console.log(`🧑 Patient created: ${pat.name}`);
  }

  console.log('🎉 Database seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
