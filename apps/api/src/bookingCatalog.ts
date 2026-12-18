import type { DetailedPractitioner } from '@anuva/shared';
import type { prisma as prismaClient } from '@anuva/database';
import { copy } from './i18n/index.js';

type SeedSpecialist = {
  key: string;
  name: string;
  subtitle: string;
  tag: string;
  role?: string;
  specialization?: string;
  summary?: string;
  experience?: string;
  imageUrl?: string;
  qualifications: string[];
  bookable: boolean;
};

export const BOOKABLE_DOCTOR_KEYS = new Set([
  'kekin-gala',
  'shraddha-tiwari',
  'freni-shah',
  'mitalee-doshi',
  'gayatri-ayyer',
  'priyanka-mahadik',
]);

/**
 * Specialists who have left. The catalog below is re-seeded on every start and always sets
 * `active: true`, so dropping someone from it is not enough on a database that already has them:
 * they are switched off here instead. An inactive specialist is not listed, cannot be booked, has no
 * assessment lens, and cannot sign in to the doctor portal. Their past consultations are kept.
 */
export const RETIRED_SPECIALIST_KEYS = ['rizwana-sayed', 'jigna-shah'] as const;

/**
 * Which detailed-assessment sections each specialist may read, by lens. This is an access-control
 * boundary, not a display hint: a specialist absent from this map reads nothing, so adding a
 * colleague to the catalog without a deliberate entry here denies rather than grants.
 */
export const SPECIALIST_LENSES: Record<string, readonly DetailedPractitioner[]> = {
  'kekin-gala': ['gynaecologist'],
  'jai-bapat': ['psychologist'],
  'mitalee-doshi': ['dietician'],
  'gayatri-ayyer': ['psychologist'],
  'shraddha-tiwari': ['gynaecologist'],
  'freni-shah': ['gynaecologist'],
  // No assessment section is routed to a physiotherapist, so she reads none of it.
  'priyanka-mahadik': [],
};

export function lensesForSpecialist(key: string | null): readonly DetailedPractitioner[] {
  if (!key) return [];
  return SPECIALIST_LENSES[key] ?? [];
}

const seedSpecialists: SeedSpecialist[] = [
  {
    key: 'kekin-gala',
    name: 'Dr. Kekin C. Gala',
    subtitle: 'Obstetrician · Gynecologist · Fertility Specialist · Laparoscopic Surgeon',
    tag: 'Gynecologist',
    role: 'Obstetrician | Gynecologist | Fertility Specialist | Laparoscopic Surgeon',
    specialization:
      'Highly experienced in advanced gynecological treatments and patient-focused care, with expertise in fertility treatment, high-risk pregnancy management, and laparoscopic surgeries.',
    summary:
      'Combines modern medical techniques with compassionate care to ensure personalized treatment and a high standard of healthcare. Also a speaker and faculty member at national and international gynecological conferences.',
    experience: 'Over a decade of medical experience',
    imageUrl: '/kekin.jpeg',
    qualifications: ['M.D.', 'F.C.P.S.', 'D.F.P.', 'D.G.O.', 'M.B.B.S.'],
    bookable: true,
  },
  {
    key: 'shraddha-tiwari',
    name: 'Dr. Shraddha Ganatra Tiwari',
    subtitle: 'Consultant Obstetrician & Gynaecologist · High-Risk Obstetrics · Infertility Management',
    tag: 'Gynecologist',
    role: 'Consultant Obstetrician & Gynaecologist',
    specialization:
      'Specialises in High-Risk Obstetrics and Infertility Management. Passionate about providing compassionate, evidence-based care and empowering women to make informed decisions about their reproductive and overall health.',
    summary:
      'Runs the YouTube channel “Dr. Shraddha Ganatra,” providing free health education and awareness on women’s health, pregnancy, fertility, menstrual health and wellness. A strong advocate of women’s empowerment, she believes that access to accurate health information is every woman’s right.',
    experience: 'Over 16 years of clinical experience',
    imageUrl: '/shraddha-tiwari.jpeg',
    qualifications: [],
    // Bookable through BOOKABLE_DOCTOR_KEYS once verified; she opens her own slots in the portal,
    // so the seed does not invent a schedule for her.
    bookable: false,
  },
  {
    key: 'freni-shah',
    name: 'Dr. Freni Shah',
    subtitle:
      'Consultant Obstetrician & Gynaecologist · High-Risk Obstetrics · Infertility Management · Laparoscopic Surgery',
    tag: 'Gynecologist',
    role: 'Consultant Obstetrician & Gynaecologist',
    specialization:
      'Key areas of professional interest include high-risk obstetrics, infertility management, laparoscopic gynaecological surgery and comprehensive women’s healthcare, spanning every stage of a woman’s life – from adolescence and reproductive years to pregnancy, perimenopause and menopause.',
    summary:
      'Believes in providing individualised, evidence-based care, with an emphasis on early diagnosis, preventive healthcare, patient education and shared decision-making. Her approach goes beyond treating medical conditions; it focuses on nurturing long-term health, wellness and quality of life. Her guiding philosophy: “Care for her with priority.”',
    experience: 'Over 10 years of clinical experience',
    imageUrl: '/freni-shah.jpeg',
    qualifications: ['MBBS', 'DNB (Obstetrics & Gynaecology)', 'MNAMS'],
    // Bookable through BOOKABLE_DOCTOR_KEYS once verified; she opens her own slots in the portal,
    // so the seed does not invent a schedule for her.
    bookable: false,
  },
  {
    key: 'mitalee-doshi',
    name: 'Mitalee Doshi',
    subtitle: 'Consulting Nutritionist · Hormone Nutrition Specialist · Menopause Expert',
    tag: 'Nutritionist',
    role: 'Consulting Nutritionist | Hormone Nutrition Specialist | Menopause Expert',
    specialization:
      'Hormone Nutrition Specialist and Menopause Expert from the Institute of Integrative Nutrition, USA. Her areas of expertise include Fat Loss, Gut Reset, Anti-Inflammatory Nutrition, Hormone Harmony and Bone Health.',
    summary:
      'Believes in addressing the root causes rather than just managing symptoms or offering quick fixes. Her approach focuses on personalised nutrition and flexible, sustainable diets without restrictive eating. She empowers you to restore balance, reclaim your energy, mood and build lasting health and vitality.',
    experience: '17+ years of experience',
    imageUrl: '/mitalee-doshi.jpeg',
    qualifications: ['Hormone Nutrition Specialist (IIN, USA)', 'Menopause Expert (IIN, USA)'],
    // Bookable through BOOKABLE_DOCTOR_KEYS once verified; she opens her own slots in the portal,
    // so the seed does not invent a schedule for her.
    bookable: false,
  },
  {
    key: 'gayatri-ayyer',
    name: 'Gayatri Ayyer',
    subtitle: 'Counseling Psychologist · 20y',
    tag: 'Therapy',
    role: 'Counseling Psychologist',
    specialization:
      'Trained in RECBT, Narrative Therapy, Play Therapy, Animal-Assisted Therapy and Supervision.',
    summary:
      'Has 20 years of experience using Client Centered therapy to treat people holistically and empower them.',
    experience: '20 years',
    imageUrl: '/gayatri-ayyer.jpeg',
    qualifications: ['PG Dip in School Counselling', 'Education Specialist in School Counselling'],
    // Bookable through BOOKABLE_DOCTOR_KEYS once verified; she opens her own slots in the portal,
    // so the seed does not invent a schedule for her.
    bookable: false,
  },
  {
    key: 'jai-bapat',
    name: 'Jai Bapat',
    subtitle: 'Counseling Psychologist · 13y',
    tag: 'Therapy',
    role: 'Counseling Psychologist',
    specialization: 'Trained in RECBT Therapy from Albert Ellis Institute (NY).',
    summary:
      'Has been working in the field of mental health for the last 13 years and has helped individuals navigate emotions and function better.',
    experience: '13 years',
    imageUrl: '/jai-bapat.jpeg',
    qualifications: [],
    bookable: false,
  },
  {
    key: 'priyanka-mahadik',
    name: 'Priyanka Mahadik',
    subtitle: 'Musculoskeletal Physiotherapist · Sports Rehabilitation · Strength and Conditioning Specialist',
    tag: 'Physiotherapy',
    role: 'Musculoskeletal Physiotherapist | Strength and Conditioning Specialist',
    specialization:
      'Specialised in Sports and Musculoskeletal Rehabilitation. Certified in Schroth-Based Physiotherapeutic Scoliosis-Specific Exercises.',
    summary:
      'Holds a Master’s in Musculoskeletal Physiotherapy and is a Certified Strength and Conditioning Specialist (ACE-approved), with 12+ years of clinical experience.',
    experience: '12+ years of clinical experience',
    imageUrl: '/priyanka-mahadik.jpeg',
    qualifications: [
      'Master’s in Musculoskeletal Physiotherapy',
      'Certified Strength and Conditioning Specialist (ACE)',
      'Schroth-Based Scoliosis-Specific Exercises (Certified)',
    ],
    // Bookable through BOOKABLE_DOCTOR_KEYS once verified; she opens her own slots in the portal,
    // so the seed does not invent a schedule for her.
    bookable: false,
  },
  {
    key: 'pooja-savla',
    name: 'Pooja Keyur Savla',
    subtitle: 'Dietitian & Nutritionist',
    tag: 'Nutrition',
    role: 'Dietitian & Nutritionist',
    qualifications: ['PGD in Dietetics and Applied Nutrition'],
    bookable: false,
  },
];

/** The profile fields a patient reads; names and qualification credentials stay as written. */
const TRANSLATABLE_FIELDS = ['subtitle', 'tag', 'role', 'specialization', 'summary', 'experience'] as const;
type TranslatableField = (typeof TRANSLATABLE_FIELDS)[number];

const SPECIALIST_TEXT = copy(
  'specialists',
  Object.fromEntries(
    seedSpecialists.map((specialist) => [
      specialist.key,
      Object.fromEntries(
        TRANSLATABLE_FIELDS.flatMap((field) =>
          specialist[field] ? [[field, specialist[field] as string]] : [],
        ),
      ),
    ]),
  ) as Record<string, Partial<Record<TranslatableField, string>>>,
);

/**
 * A specialist's profile text in the request's language. Translations are of the seeded English,
 * so a profile an admin has since edited keeps the stored text rather than an outdated translation.
 */
export function localizeSpecialistField(
  key: string,
  field: TranslatableField,
  stored: string | null,
): string | null {
  const seed = seedSpecialists.find((specialist) => specialist.key === key);
  if (!stored || !seed || seed[field] !== stored) {
    return stored;
  }
  return SPECIALIST_TEXT[key]?.[field] ?? stored;
}

let bookingCatalogReadyPromise: Promise<void> | null = null;

type PrismaClientLike = typeof prismaClient;

export function ensureBookingCatalog(prisma: PrismaClientLike): Promise<void> {
  if (!bookingCatalogReadyPromise) {
    bookingCatalogReadyPromise = seedBookingCatalog(prisma);
  }

  return bookingCatalogReadyPromise;
}

async function seedBookingCatalog(prisma: PrismaClientLike): Promise<void> {
  await prisma.specialist.updateMany({
    where: { key: { in: [...RETIRED_SPECIALIST_KEYS] }, active: true },
    data: { active: false },
  });

  const specialistIdsByKey = new Map<string, string>();

  for (const specialist of seedSpecialists) {
    const upserted = await prisma.specialist.upsert({
      where: { key: specialist.key },
      create: {
        key: specialist.key,
        name: specialist.name,
        subtitle: specialist.subtitle,
        role: specialist.role,
        specialization: specialist.specialization,
        summary: specialist.summary,
        experience: specialist.experience,
        tag: specialist.tag,
        imageUrl: specialist.imageUrl,
        active: true,
      },
      update: {
        name: specialist.name,
        subtitle: specialist.subtitle,
        role: specialist.role,
        specialization: specialist.specialization,
        summary: specialist.summary,
        experience: specialist.experience,
        tag: specialist.tag,
        imageUrl: specialist.imageUrl,
        active: true,
      },
      select: { id: true },
    });

    specialistIdsByKey.set(specialist.key, upserted.id);

    await prisma.specialistQualification.deleteMany({
      where: { specialistId: upserted.id },
    });

    if (specialist.qualifications.length > 0) {
      await prisma.specialistQualification.createMany({
        data: specialist.qualifications.map((label) => ({
          specialistId: upserted.id,
          label,
        })),
      });
    }
  }

  const now = new Date();
  const slotRows: { specialistId: string; startsAt: Date; endsAt: Date }[] = [];

  for (const specialist of seedSpecialists) {
    if (!specialist.bookable) continue;

    const specialistId = specialistIdsByKey.get(specialist.key);
    if (!specialistId) continue;

    for (let dayOffset = 1; dayOffset <= 14; dayOffset += 1) {
      const date = new Date(now);
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() + dayOffset);

      const dayOfWeek = date.getDay();
      if (dayOfWeek === 0) continue;

      const times =
        specialist.key === 'kekin-gala'
          ? [
              { hour: 10, minute: 0 },
              { hour: 10, minute: 30 },
              { hour: 11, minute: 0 },
              { hour: 11, minute: 30 },
            ]
          : [
              { hour: 14, minute: 0 },
              { hour: 14, minute: 30 },
              { hour: 15, minute: 0 },
            ];

      for (const time of times) {
        const startsAt = new Date(date);
        startsAt.setHours(time.hour, time.minute, 0, 0);
        const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);
        slotRows.push({ specialistId, startsAt, endsAt });
      }
    }
  }

  if (slotRows.length > 0) {
    await prisma.consultationSlot.createMany({
      data: slotRows,
      skipDuplicates: true,
    });
  }
}
