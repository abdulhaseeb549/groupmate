import type { StudyTrack } from '../state/aboutYou';
import type { ExtractedQuestion, QuestionLevel } from '../state/studyQuiz';

/**
 * The five questions a new student answers before making an account (screens/
 * StartScreen, 22 Dec). Written for this file: plain, settled facts from each
 * course's first year, one step harder each time. They ship inside the app,
 * so they cost nothing and need no internet.
 *
 * Changing a question here changes it only for students who start after the
 * update: the ones already answered are saved in the student's account.
 */

export type StarterSet = {
  /** The small line over "Question 1 of 5", and the score page's title. */
  subject: string;
  questions: ExtractedQuestion[];
};

/** Which of the four is right, by its letter: easier to check against the options than a number. */
type Letter = 'A' | 'B' | 'C' | 'D';

function q(level: QuestionLevel, prompt: string, choices: [string, string, string, string], right: Letter, explanation: string): ExtractedQuestion {
  return { prompt, choices, correctIndex: 'ABCD'.indexOf(right), explanation, level, kind: 'single' };
}

const ANATOMY: StarterSet = {
  subject: 'Anatomy',
  questions: [
    q('remember', 'Which is the longest bone in the body?', ['Tibia', 'Femur', 'Humerus', 'Fibula'], 'B', 'The femur, the thigh bone, is the longest and strongest bone in the body.'),
    q('remember', 'Which nerve makes the diaphragm contract?', ['Phrenic nerve', 'Vagus nerve', 'Long thoracic nerve', 'Accessory nerve'], 'A', 'The phrenic nerve (C3, C4, C5) is the motor supply of the diaphragm.'),
    q('remember', 'The left ventricle pumps blood into which vessel?', ['Pulmonary trunk', 'Superior vena cava', 'Aorta', 'Pulmonary vein'], 'C', 'The left ventricle sends oxygenated blood into the aorta; the right ventricle sends blood into the pulmonary trunk.'),
    q('understand', 'The deltoid is paralysed. Which movement is lost the most?', ['Bending the elbow', 'Raising the arm to the side', 'Turning the palm up', 'Bending the wrist'], 'B', 'The deltoid is the main abductor of the arm: it raises the arm to the side after the first few degrees.'),
    q('apply', 'After a fracture of the middle of the humerus, a patient cannot lift the wrist. Which nerve is injured?', ['Ulnar nerve', 'Median nerve', 'Axillary nerve', 'Radial nerve'], 'D', 'The radial nerve runs in the spiral groove of the humerus and supplies the wrist extensors. Its injury there gives wrist drop.'),
  ],
};

const AYURVEDA: StarterSet = {
  subject: 'Ayurveda',
  questions: [
    q('remember', 'Which are the three doshas?', ['Vata, Pitta, Kapha', 'Rasa, Rakta, Mamsa', 'Sattva, Rajas, Tamas', 'Mutra, Purisha, Sveda'], 'A', 'Vata, Pitta and Kapha are the three sharira doshas.'),
    q('remember', 'How many dhatus are there in the body?', ['Three', 'Five', 'Seven', 'Thirteen'], 'C', 'The seven dhatus are Rasa, Rakta, Mamsa, Meda, Asthi, Majja and Shukra.'),
    q('remember', 'Which Samhita is best known for surgery?', ['Charaka Samhita', 'Sushruta Samhita', 'Kashyapa Samhita', 'Sharangadhara Samhita'], 'B', 'The Sushruta Samhita is the main classical text of Shalya Tantra, surgery.'),
    q('understand', 'Which dosha governs movement in the body?', ['Kapha', 'Pitta', 'All three equally', 'Vata'], 'D', 'Vata governs all movement. Pitta governs digestion and heat; Kapha gives stability.'),
    q('apply', 'A patient has burning in the chest, sour belching and a feeling of heat. Which dosha is most likely raised?', ['Pitta', 'Vata', 'Kapha', 'None of them'], 'A', 'Burning (daha), sourness and heat are signs of raised Pitta.'),
  ],
};

const HOMOEOPATHY: StarterSet = {
  subject: 'Homoeopathy',
  questions: [
    q('remember', 'Who founded homoeopathy?', ['Samuel Hahnemann', 'Constantine Hering', 'James Tyler Kent', 'Hippocrates'], 'A', 'Dr Samuel Hahnemann, a German physician, founded homoeopathy.'),
    q('remember', 'What does "Similia similibus curentur" mean?', ['Let opposites be cured by opposites', 'First, do no harm', 'Let likes be cured by likes', 'The smallest dose cures'], 'C', 'It is the law of similars: let likes be cured by likes.'),
    q('remember', 'Which book gives the principles of homoeopathy in numbered aphorisms?', ['Materia Medica Pura', 'Organon of Medicine', 'The Chronic Diseases', "Kent's Repertory"], 'B', "Hahnemann's Organon of Medicine sets out the principles in numbered aphorisms."),
    q('understand', 'Testing which substance on himself led Hahnemann to the law of similars?', ['Arnica', 'Belladonna', 'Sulphur', 'Cinchona bark'], 'D', 'In 1790 he took Cinchona (Peruvian) bark and noted symptoms like those of the fever it was used for.'),
    q('remember', 'On the centesimal scale, 1 part of medicine is mixed with how many parts of vehicle?', ['9 parts', '99 parts', '999 parts', '50,000 parts'], 'B', 'Centesimal is 1 part in 100: 1 part of medicine with 99 parts of vehicle. Decimal is 1 with 9.'),
  ],
};

const APTITUDE: StarterSet = {
  subject: 'Aptitude',
  questions: [
    q('remember', 'Which number comes next? 3, 6, 12, 24, …', ['36', '48', '54', '96'], 'B', 'Each number is double the one before it: 24 × 2 = 48.'),
    q('understand', 'A price goes up from ₹200 to ₹250. By how much has it gone up?', ['5%', '20%', '25%', '50%'], 'C', 'The rise is ₹50, and 50 out of the first price, 200, is 25%.'),
    q('understand', 'All roses are flowers. Some flowers fade quickly. What is certain?', ['All roses fade quickly', 'Some roses fade quickly', 'No rose fades quickly', 'None of these'], 'D', 'The flowers that fade quickly may or may not be roses, so nothing about roses is certain.'),
    q('apply', '4 people finish a job in 6 days. At the same speed, how long do 8 people take?', ['3 days', '4 days', '8 days', '12 days'], 'A', 'The job is 4 × 6 = 24 days of work. 24 ÷ 8 = 3 days.'),
    q('apply', 'A train covers 120 km in 1½ hours. What is its average speed?', ['60 km/h', '75 km/h', '80 km/h', '90 km/h'], 'C', '120 ÷ 1.5 = 80 km/h.'),
  ],
};

const BIOLOGY: StarterSet = {
  subject: 'Biology',
  questions: [
    q('remember', 'Which part of the cell makes most of its energy?', ['Nucleus', 'Mitochondria', 'Ribosome', 'Golgi body'], 'B', "Mitochondria make most of the cell's ATP by aerobic respiration."),
    q('remember', 'Which blood cells carry oxygen?', ['Platelets', 'Lymphocytes', 'Red blood cells', 'Neutrophils'], 'C', 'Red blood cells carry oxygen, bound to haemoglobin.'),
    q('understand', 'A plant cell is placed in pure water. Why does it not burst?', ['Its cell wall pushes back', 'Water cannot enter it', 'It has no cell membrane', 'Its nucleus takes in the water'], 'A', 'Water enters by osmosis and the cell swells, but the firm cell wall pushes back and stops it bursting.'),
    q('remember', 'In which phase of mitosis do the chromosomes line up in the middle of the cell?', ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'], 'B', 'In metaphase the chromosomes line up at the equator of the cell. They separate in anaphase.'),
    q('apply', 'In peas, tall (T) is dominant over short (t). Two Tt plants are crossed. How many of the new plants are expected to be short?', ['All of them', '3 in 4', 'Half', '1 in 4'], 'D', 'Tt × Tt gives TT, Tt, Tt and tt. Only tt is short: 1 in 4.'),
  ],
};

const PHYSICS: StarterSet = {
  subject: 'Physics',
  questions: [
    q('remember', 'Which of these is a vector?', ['Speed', 'Mass', 'Force', 'Energy'], 'C', 'Force has a size and a direction. Speed, mass and energy have only a size.'),
    q('understand', 'A ball is thrown straight up. What is its acceleration at the highest point?', ['Zero', '9.8 m/s², downwards', '9.8 m/s², upwards', 'It depends on its mass'], 'B', 'Its velocity is zero there for a moment, but gravity still acts: 9.8 m/s² downwards.'),
    q('understand', 'A force acts at a right angle to the way a body moves. How much work does it do?', ['None', 'The most it can', 'Force × distance', 'A negative amount'], 'A', 'W = F d cos θ, and cos 90° = 0, so the work done is zero.'),
    q('understand', 'A wire is replaced by one twice as long, of the same material and thickness. Its resistance becomes…', ['Half', 'The same', 'Twice', 'Four times'], 'C', 'R = ρL/A: with the same material and thickness, resistance grows in step with length.'),
    q('apply', 'A car starts from rest and reaches 20 m/s in 5 s at a steady rate. What is its acceleration?', ['0.25 m/s²', '15 m/s²', '100 m/s²', '4 m/s²'], 'D', 'a = (v − u) ÷ t = (20 − 0) ÷ 5 = 4 m/s².'),
  ],
};

const SETS: Record<StudyTrack, StarterSet> = {
  mbbs: ANATOMY,
  bams: AYURVEDA,
  bhms: HOMOEOPATHY,
  college: APTITUDE,
  class11_12: BIOLOGY,
  neet_jee: PHYSICS,
  neet: PHYSICS,
  jee: PHYSICS,
};

export function starterSet(track: StudyTrack): StarterSet {
  return SETS[track];
}

/** What the five are called once they are in the student's account. */
export function starterTitle(set: StarterSet): string {
  return `${set.subject}, first ${set.questions.length}`;
}
