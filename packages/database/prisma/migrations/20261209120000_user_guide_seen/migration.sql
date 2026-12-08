-- In-app guide: which parts of the Home tour, first-steps checklist and screen tips she has seen.
ALTER TABLE "User" ADD COLUMN "guideSeen" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Everyone already using the app knows their way around: the tour and the screen tips are for new
-- accounts. The first-steps checklist is left on for them, since it only lists what is still undone.
UPDATE "User"
SET "guideSeen" = ARRAY['home-tour', 'tip-chat', 'tip-track', 'tip-report', 'tip-care', 'tip-library', 'tip-qa', 'tip-booking']
WHERE "onboardingCompleted" = true;
