import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  FileText,
  Flag,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { BRAND_INFO, DRC_PROVINCES, KINSHASA_COMMUNES } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { MultiPrice, extractCdfFromLabel } from '../lib/currency.tsx';
import { formatHeureCongo, saveCandidatEmploiOnline } from '../lib/firestoreSync.ts';
import { buildCardWhatsappUrl, formatPubDate, formatWhatsappDisplay, hasCardPhone } from '../lib/cardFormat.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type { CvItem, CvVisibility, ExpertProfile, JobOffer, JobOfferType, PortfolioEntry, UserAccount } from '../types.ts';
import { DrcLocationFields } from './DrcLocationFields.tsx';
import { MatriculeCard } from './MatriculeCard.tsx';

interface JobsViewProps {
  jobs: JobOffer[];
  cvs?: CvItem[];
  hasMoreCvs?: boolean;
  onLoadMoreCvs?: () => void;
  initialSelectedJob: JobOffer | null;
  currentUser: UserAccount | null;
  currentProvider: ExpertProfile | null;
  onUserUpdated?: (user: UserAccount) => void;
  onGoToSubscription: () => void;
  onGoToProfile: () => void;
  onJobSubmitted: () => void;
}

export const JobsView: React.FC<JobsViewProps> = ({
  jobs,
  cvs = [],
  hasMoreCvs = false,
  onLoadMoreCvs,
  initialSelectedJob,
  currentUser,
  currentProvider,
  onUserUpdated,
  onGoToSubscription,
  onGoToProfile,
  onJobSubmitted,
}) => {
  const { lang, t, tr } = useLanguage();
  const formatJobType = (type: string) => {
    if (type === 'Emploi CDI') return tr.jobs_type_cdi;
    if (type === 'CDD') return tr.jobs_type_cdd;
    if (type === 'Stage') return tr.jobs_type_internship;
    if (type === 'Mission') return tx(lang, 'Mission', 'Mission', 'Contract', 'Kazi Maalum');
    return type;
  };
  const [subTab, setSubTab] = useState<'cvs' | 'offers' | 'portfolio' | 'publish'>('cvs');
  const [selectedJob, setSelectedJob] = useState<JobOffer | null>(initialSelectedJob);

  // Modal Publier mon CV (collection 'cvs')
  const [showPublishCvModal, setShowPublishCvModal] = useState(false);
  const [cvNom, setCvNom] = useState(currentUser?.name || '');
  const [cvMetier, setCvMetier] = useState('');
  const [cvExperience, setCvExperience] = useState('');
  const [cvWhatsapp, setCvWhatsapp] = useState(currentUser?.phone || '');
  const [cvVille, setCvVille] = useState(currentUser?.commune || currentUser?.province || 'Kinshasa');
  const [cvDesc, setCvDesc] = useState('');
  const [cvPhotoDataUrl, setCvPhotoDataUrl] = useState<string>('');
  const [cvDocFileName, setCvDocFileName] = useState<string>('');
  const [cvDocDataUrl, setCvDocDataUrl] = useState<string>('');
  const [cvSkillsInput, setCvSkillsInput] = useState<string>('');
  const [cvCountry, setCvCountry] = useState<string>('RDC');
  const [cvVisibility, setCvVisibility] = useState<CvVisibility>('PRIVE');
  const [cvConsentShare, setCvConsentShare] = useState<boolean>(false);
  const [serverCvs, setServerCvs] = useState<CvItem[]>([]);
  const [cvMetierFilter, setCvMetierFilter] = useState<string>('all');
  const [cvSaving, setCvSaving] = useState(false);
  const [cvSuccessMsg, setCvSuccessMsg] = useState<string | null>(null);
  const [cvErrorMsg, setCvErrorMsg] = useState<string | null>(null);
  const [cvSearchQ, setCvSearchQ] = useState('');
  const [failedCvPhotos, setFailedCvPhotos] = useState<Record<string, true>>({});
  const [applyConsentShare, setApplyConsentShare] = useState<boolean>(false);
  const [reportingJobId, setReportingJobId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<string>('');
  const [reportFeedback, setReportFeedback] = useState<{ jobId: string; text: string; isError?: boolean } | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);

  // Filtres offres
  const [searchQ, setSearchQ] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'emploi' | 'stage'>('all');
  const [provinceFilter, setProvinceFilter] = useState('all');
  const [domainFilter, setDomainFilter] = useState('all');

  // Formulaire candidature (spontanée immédiate + offre)
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [whatsapp, setWhatsapp] = useState(currentUser?.phone || '');
  const [candidateEmail, setCandidateEmail] = useState(currentUser?.email || '');
  const [province, setProvince] = useState(currentUser?.province || 'Kinshasa');
  const [commune, setCommune] = useState(currentUser?.commune || 'Gombe');
  const [skills, setSkills] = useState('');
  const [desiredTrade, setDesiredTrade] = useState('');
  const [experience, setExperience] = useState('');
  const [presentation, setPresentation] = useState('');
  const [cvFileName, setCvFileName] = useState('');
  const [cvDataUrl, setCvDataUrl] = useState<string | undefined>(undefined);
  const [passportPhotoDataUrl, setPassportPhotoDataUrl] = useState<string | undefined>(undefined);
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applySuccessMsg, setApplySuccessMsg] = useState<string | null>(null);
  const [applyJobMatricule, setApplyJobMatricule] = useState<string | null>(currentUser?.jobMatricule || null);
  const [applyErrorMsg, setApplyErrorMsg] = useState<string | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [directSuccessMsg, setDirectSuccessMsg] = useState<string | null>(null);
  const [directErrorMsg, setDirectErrorMsg] = useState<string | null>(null);

  // Portfolio Skills to Jobs
  const [portfolioEntries, setPortfolioEntries] = useState<PortfolioEntry[]>([]);
  const [portKind, setPortKind] = useState<PortfolioEntry['kind']>('Compétence');
  const [portTitle, setPortTitle] = useState('');
  const [portDetail, setPortDetail] = useState('');
  const [portYear, setPortYear] = useState('2026');
  const [portLoading, setPortLoading] = useState(false);

  // Publication offre Entreprise
  const [jobTitle, setJobTitle] = useState('');
  const [jobType, setJobType] = useState<JobOfferType>('Stage');
  const [jobProvince, setJobProvince] = useState(currentUser?.province || 'Kinshasa');
  const [jobCommune, setJobCommune] = useState(currentUser?.commune || 'Gombe');
  const [jobDomain, setJobDomain] = useState('Commerce & Vente');
  const [jobSalary, setJobSalary] = useState('250 000 CDF / mois');
  const [jobSalaryCdf, setJobSalaryCdf] = useState('250000');
  const [jobDescription, setJobDescription] = useState('');
  const [jobSkills, setJobSkills] = useState('');
  const [jobCountry, setJobCountry] = useState('RDC');
  const [jobIsInternational, setJobIsInternational] = useState(false);
  const [jobConditions, setJobConditions] = useState('');
  const [jobDeadline, setJobDeadline] = useState('2026-12-30');
  const [jobPositions, setJobPositions] = useState(1);
  const [jobStatusMsg, setJobStatusMsg] = useState<string | null>(null);
  const [jobErrorMsg, setJobErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  useEffect(() => {
    setSelectedJob(initialSelectedJob);
    if (initialSelectedJob) setSubTab('offers');
    setShowApplyForm(false);
    setApplySuccessMsg(null);
  }, [initialSelectedJob]);

  useEffect(() => {
    api
      .getPortfolio()
      .then((res) => setPortfolioEntries(res.entries))
      .catch(() => {});
    api
      .getCvDirectory()
      .then((res) => setServerCvs(res.cvs || []))
      .catch(() => {});
  }, [currentUser]);

  const effectiveJobs = useMemo<JobOffer[]>(() => {
    if (jobs.length > 0) return jobs;
    return [
      {
        id: 'sample-job-1',
        companyId: 'comp-kin-1',
        companyName: 'Congo BTP & Construction SARL',
        companyLogoKey: 'CB',
        title: tx(lang, 'Maçon qualifié — Chantier BTP', 'Maçon ya mayele — Chantier BTP', 'Qualified Mason — Construction Site', 'Mwashi Mtaalamu — Eneo la Ujenzi'),
        type: 'Emploi CDI',
        domain: tx(lang, 'BTP & Construction', 'Botongi & BTP', 'Construction & Civil Works', 'Ujenzi'),
        province: 'Kinshasa',
        commune: 'Gombe',
        salaryCdf: 350000,
        salaryLabel: `350 000 CDF ${tr.jobs_per_month}`,
        description: tx(
          lang,
          'Maçon expérimenté pour gros œuvre, crépissage et pose de carrelage à Kinshasa.',
          'Maçon ya boyebi mpo na botongi, crépissage mpe kotia carreaux na Kinshasa.',
          'Experienced mason for structural work, plastering and tiling in Kinshasa.',
          'Mwashi mzoefu kwa ujenzi, upigaji lipu na vigae Kinshasa.'
        ),
        skills: [
          tx(lang, 'Maçonnerie', 'Botongi', 'Masonry', 'Uashi'),
          tx(lang, 'Carrelage', 'Carreaux', 'Tiling', 'Vigae'),
          tx(lang, 'Lecture de plan', 'Kotanga plan', 'Blueprint reading', 'Kusoma ramani'),
        ],
        deadline: '2026-12-30',
        positions: 2,
        status: 'VALIDÉE',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'sample-job-2',
        companyId: 'comp-kin-2',
        companyName: 'Kinshasa Énergie Solaire',
        companyLogoKey: 'KE',
        title: tx(lang, 'Électricien Bâtiment & Solaire', 'Électricien ya Ndako & Solaire', 'Building & Solar Electrician', 'Fundi Umeme & Jua'),
        type: 'CDD',
        domain: tx(lang, 'Électricité & Solaire', 'Kura & Solaire', 'Electrical & Solar', 'Umeme & Jua'),
        province: 'Kinshasa',
        commune: 'Ngaliema',
        salaryCdf: 400000,
        salaryLabel: `400 000 CDF ${tr.jobs_per_month}`,
        description: tx(
          lang,
          'Installation de panneaux solaires, onduleurs et câblage résidentiel.',
          'Kotia ba panneaux solaires, ba onduleurs mpe ba fils ya kura na ndako.',
          'Installation of solar panels, inverters and residential wiring.',
          'Ufungaji wa paneli za jua, vibadilishaji umeme na nyaya za nyumbani.'
        ),
        skills: [
          tx(lang, 'Électricité', 'Kura', 'Electrical', 'Umeme'),
          tx(lang, 'Solaire', 'Solaire', 'Solar', 'Jua'),
          tx(lang, 'Onduleur', 'Onduleur', 'Inverter', 'Kibadilishaji'),
        ],
        deadline: '2026-12-30',
        positions: 1,
        status: 'VALIDÉE',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'sample-job-3',
        companyId: 'comp-kin-3',
        companyName: 'Matériaux Limete Distribution',
        companyLogoKey: 'ML',
        title: tx(lang, 'Chauffeur Livreur Matériaux', 'Chauffeur ya Komema Bisaleli', 'Materials Delivery Driver', 'Dereva wa Kusafirisha Vifaa'),
        type: 'Emploi CDI',
        domain: tx(lang, 'Logistique & Transport', 'Transport & Logistique', 'Logistics & Transport', 'Usafirishaji'),
        province: 'Kinshasa',
        commune: 'Limete',
        salaryCdf: 280000,
        salaryLabel: `280 000 CDF ${tr.jobs_per_month}`,
        description: tx(
          lang,
          'Livraison de ciment, sable et fer à béton dans les communes de Kinshasa.',
          'Komema ciment, zelu mpe fer à béton na ba communes ya Kinshasa.',
          'Delivery of cement, sand and rebar across Kinshasa communes.',
          'Usafirishaji wa saruji, mchanga na chuma katika wilaya za Kinshasa.'
        ),
        skills: [
          tx(lang, 'Permis B/C', 'Permis B/C', 'License B/C', 'Leseni B/C'),
          tx(lang, 'Connaissance Kinshasa', 'Boyebi ya Kinshasa', 'Kinshasa routes', 'Ujuzi wa Kinshasa'),
        ],
        deadline: '2026-12-30',
        positions: 2,
        status: 'VALIDÉE',
        createdAt: new Date().toISOString(),
      },
    ];
  }, [jobs, lang, tr.jobs_per_month]);

  const domains = useMemo(() => Array.from(new Set(effectiveJobs.map((j) => j.domain))), [effectiveJobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return effectiveJobs.filter((j) => {
      if (kindFilter === 'stage' && j.type !== 'Stage') return false;
      if (kindFilter === 'emploi' && j.type === 'Stage') return false;
      if (provinceFilter !== 'all' && (j.province || 'Kinshasa') !== provinceFilter) return false;
      if (domainFilter !== 'all' && j.domain !== domainFilter) return false;
      if (q) {
        const hay = `${j.title} ${j.companyName} ${j.province || ''} ${j.commune} ${j.domain} ${j.skills.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [effectiveJobs, searchQ, kindFilter, provinceFilter, domainFilter]);

  const handleCvUpload = (file: File | null) => {
    if (!file) return;
    if (file.size > 1_800_000) {
      setApplyErrorMsg(
        tx(lang, 'Le fichier CV doit faire moins de 1,8 Mo (PDF ou Image).', 'Fichier ya CV esengeli ezala na nse ya 1,8 Mo.', 'CV file must be under 1.8 MB (PDF or Image).', 'Faili ya CV lazima iwe chini ya MB 1.8.')
      );
      return;
    }
    setCvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCvDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePassportUpload = async (file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 600, 0.78);
      setPassportPhotoDataUrl(compressed);
    } catch {
      setDirectErrorMsg(tx(lang, 'Impossible de lire la photo passeport.', 'Ekoki te kotanga photo passeport.', 'Unable to read passport photo.', 'Imeshindwa kusoma picha ya pasipoti.'));
    }
  };

  const handleCvPhotoUpload = async (file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 0.8);
      setCvPhotoDataUrl(compressed);
    } catch {
      setCvErrorMsg(tx(lang, 'Impossible de lire la photo.', 'Ekoki te kotanga photo.', 'Unable to read photo.', 'Imeshindwa kusoma picha.'));
    }
  };

  const handleCvDocUpload = (file: File | null) => {
    if (!file) return;
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setCvErrorMsg(
        tx(lang, 'Format invalide : PDF, PNG, JPEG ou WebP uniquement.', 'Format esimbami te: PDF, PNG, JPEG to WebP kaka.', 'Invalid format: PDF, PNG, JPEG or WebP only.', 'Muundo batili: PDF, PNG, JPEG au WebP pekee.')
      );
      return;
    }
    if (file.size > 1_800_000) {
      setCvErrorMsg(
        tx(lang, 'Le fichier CV doit faire moins de 1,8 Mo.', 'Fichier CV esengeli ezala na nse ya 1,8 Mo.', 'CV file must be under 1.8 MB.', 'Faili ya CV lazima iwe chini ya MB 1.8.')
      );
      return;
    }
    setCvDocFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCvDocDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublishCvSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCvErrorMsg(null);
    if (!currentUser) {
      setCvErrorMsg(
        tx(
          lang,
          'Veuillez vous connecter à votre compte NAYOpro pour enregistrer votre CV en toute sécurité.',
          'Kota na compte na yo ya NAYOpro mpo na kobomba CV na yo.',
          'Please sign in to your NAYOpro account to save your CV securely.',
          'Tafadhali ingia kwenye akaunti yako ya NAYOpro kuhifadhi CV kwa usalama.'
        )
      );
      return;
    }
    if (!cvNom.trim() || !cvMetier.trim() || !cvWhatsapp.trim()) {
      setCvErrorMsg(
        tx(
          lang,
          'Veuillez remplir votre nom, métier et numéro WhatsApp.',
          'Koma kombo, musala mpe nimero ya WhatsApp.',
          'Please fill in your name, trade and WhatsApp number.',
          'Tafadhali jaza jina, kazi na nambari ya WhatsApp.'
        )
      );
      return;
    }
    if (cvVisibility === 'ENTREPRISES_VERIFIEES' && !cvConsentShare) {
      setCvErrorMsg(
        tx(
          lang,
          'Veuillez cocher votre consentement explicite avant de partager votre CV avec les entreprises vérifiées.',
          'Ndima liboso ya kokabola CV na yo na ba entreprises ya solo.',
          'Please check your explicit consent before sharing your CV with verified companies.',
          'Tafadhali kubali kabla ya kushiriki CV yako na kampuni zilizothibitishwa.'
        )
      );
      return;
    }
    setCvSaving(true);
    try {
      const res = await api.createManagedCv({
        nom: cvNom.trim(),
        photoUrl: cvPhotoDataUrl || undefined,
        metier: cvMetier.trim(),
        experience: cvExperience.trim() || 'Expérience confirmée',
        whatsapp: cvWhatsapp.trim(),
        ville: cvVille.trim() || 'Kinshasa',
        country: cvCountry.trim() || 'RDC',
        skills: cvSkillsInput.trim(),
        description: cvDesc.trim() || undefined,
        visibility: cvVisibility,
        consentShare: cvConsentShare,
        cvFileName: cvDocFileName || undefined,
        cvDataUrl: cvDocDataUrl || undefined,
      });
      setServerCvs((prev) => [res.cv, ...prev.filter((c) => c.id !== res.cv.id)]);
      setCvSuccessMsg(res.message);
      setCvMetier('');
      setCvExperience('');
      setCvSkillsInput('');
      setCvDesc('');
      setCvPhotoDataUrl('');
      setCvDocFileName('');
      setCvDocDataUrl('');
      setCvConsentShare(false);
      setCvVisibility('PRIVE');
      setShowPublishCvModal(false);
      setSubTab('cvs');
    } catch (err) {
      setCvErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du CV.');
    } finally {
      setCvSaving(false);
    }
  };

  const mergedCvs = useMemo<CvItem[]>(() => {
    const map = new Map<string, CvItem>();
    for (const c of serverCvs) map.set(c.id, c);
    for (const c of cvs) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [serverCvs, cvs]);

  const cvMetiers = useMemo(() => Array.from(new Set(mergedCvs.map((c) => c.metier).filter(Boolean))), [mergedCvs]);

  const filteredCvs = useMemo(() => {
    const q = cvSearchQ.trim().toLowerCase();
    return mergedCvs.filter((c) => {
      if (cvMetierFilter !== 'all' && c.metier !== cvMetierFilter) return false;
      if (!q) return true;
      return `${c.nom} ${c.metier} ${c.experience} ${c.ville} ${c.country || ''} ${(c.skills || []).join(' ')} ${c.description || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [mergedCvs, cvSearchQ, cvMetierFilter]);

  const handleReportJobSubmit = async (jobId: string) => {
    if (!currentUser) {
      setReportFeedback({ jobId, text: 'Connectez-vous pour signaler une offre suspecte.', isError: true });
      return;
    }
    if (reportReason.trim().length < 5) {
      setReportFeedback({ jobId, text: 'Décrivez brièvement le motif (min 5 caractères).', isError: true });
      return;
    }
    setReportSubmitting(true);
    try {
      const res = await api.reportJobOffer(jobId, reportReason.trim());
      setReportFeedback({ jobId, text: res.message });
      setReportingJobId(null);
      setReportReason('');
    } catch (err) {
      setReportFeedback({
        jobId,
        text: err instanceof Error ? err.message : 'Erreur lors du signalement.',
        isError: true,
      });
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleDirectCandidateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDirectErrorMsg(null);
    setDirectSuccessMsg(null);
    const errs: Record<string, string> = {};
    if (!fullName.trim()) {
      errs['job-direct-fullname'] = tx(lang, 'Nom complet obligatoire.', 'Kombo mobimba esengeli.', 'Full name is required.', 'Jina kamili linahitajika.');
    }
    if (!whatsapp.trim()) {
      errs['job-direct-whatsapp'] = tx(lang, 'Téléphone / WhatsApp obligatoire.', 'Téléphone / WhatsApp esengeli.', 'Phone / WhatsApp is required.', 'Simu / WhatsApp inahitajika.');
    }
    if (!candidateEmail.trim() || !candidateEmail.includes('@')) {
      errs['job-direct-email'] = tx(lang, 'Email valide obligatoire.', 'Email ya solo esengeli.', 'Valid email is required.', 'Barua pepe halali inahitajika.');
    }
    if (!desiredTrade.trim()) {
      errs['job-direct-trade'] = tx(lang, 'Métier souhaité obligatoire.', 'Musala olingi esengeli.', 'Desired job is required.', 'Kazi unayotaka inahitajika.');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstId = Object.keys(errs)[0];
      setDirectErrorMsg(errs[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({
      ...prev,
      'job-direct-fullname': '',
      'job-direct-whatsapp': '',
      'job-direct-email': '',
      'job-direct-trade': '',
    }));
    await runLocked('job-direct-submit', async () => {
      setApplySubmitting(true);
      try {
        const candId = `cand_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await saveCandidatEmploiOnline({
          id: candId,
          jobOfferId: 'candidature-spontanee',
          jobTitle: desiredTrade.trim(),
          fullName: fullName.trim(),
          phone: whatsapp.trim(),
          email: candidateEmail.trim(),
          commune: commune || 'Gombe',
          desiredTrade: desiredTrade.trim(),
          experience: experience.trim() || 'Non précisée',
          motivation: presentation.trim() || `Candidature pour ${desiredTrade.trim()} à ${commune}`,
          cvFileName: cvFileName || undefined,
          cvDataUrl,
          passportPhotoDataUrl,
        });

        // Ne jamais transmettre automatiquement une candidature spontanée à une entreprise (jobs[0]) sans consentement explicite.
        setDirectSuccessMsg(`${tx(lang, 'Candidature spontanée transmise à l’Admin NAYOpro (non partagée sans votre accord)', 'Candidature etindami na Admin NAYOpro kaka', 'Spontaneous application sent to NAYOpro Admin (not shared without your consent)', 'Maombi yametumwa kwa Msimamizi wa NAYOpro pekee')} - ${formatHeureCongo()}`);
        setDesiredTrade('');
        setExperience('');
        setPresentation('');
        setCvFileName('');
        setCvDataUrl(undefined);
        setPassportPhotoDataUrl(undefined);
      } catch (err) {
        setDirectErrorMsg(
          err instanceof Error
            ? `${tx(lang, 'Erreur :', 'Libunga :', 'Error:', 'Hitilafu:')} ${err.message}`
            : tx(lang, 'Erreur réseau lors de l’envoi.', 'Libunga ya réseau ntango ya kotinda.', 'Network error while sending.', 'Hitilafu ya mtandao.')
        );
      } finally {
        setApplySubmitting(false);
      }
    });
  };

  const handleGenerateApplicantMatricule = async () => {
    await runLocked('job-gen-code', async () => {
      setGeneratingCode(true);
      try {
        const res = await api.registerJobApplicant();
        setApplyJobMatricule(res.jobMatricule);
        onUserUpdated?.(res.user);
      } finally {
        setGeneratingCode(false);
      }
    });
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob) return;
    setApplyErrorMsg(null);
    const errs: Record<string, string> = {};
    if (!fullName.trim()) {
      errs['job-apply-fullname'] = tx(lang, 'Nom complet obligatoire.', 'Kombo mobimba esengeli.', 'Full name is required.', 'Jina kamili linahitajika.');
    }
    if (!whatsapp.trim()) {
      errs['job-apply-whatsapp'] = tx(lang, 'Téléphone WhatsApp obligatoire.', 'Téléphone WhatsApp esengeli.', 'WhatsApp phone is required.', 'Simu ya WhatsApp inahitajika.');
    }
    if (!candidateEmail.trim() || !candidateEmail.includes('@')) {
      errs['job-apply-email'] = tx(lang, 'Votre adresse Email est obligatoire.', 'Email na yo esengeli.', 'Your email address is required.', 'Barua pepe yako inahitajika.');
    }
    if (!skills.trim()) {
      errs['job-apply-skills'] = tx(lang, 'Indiquez vos compétences.', 'Koma mayele na yo.', 'Enter your skills.', 'Weka ujuzi wako.');
    }
    if (!presentation.trim()) {
      errs['job-apply-presentation'] = tx(lang, 'Ajoutez une courte présentation.', 'Koma bolakisi ya mokuse.', 'Add a short introduction.', 'Ongeza utambulisho mfupi.');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstId = Object.keys(errs)[0];
      setApplyErrorMsg(errs[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    if (!applyConsentShare) {
      setApplyErrorMsg(
        tx(
          lang,
          'Veuillez cocher votre consentement explicite avant de transmettre votre CV et vos coordonnées à cette entreprise.',
          'Ndima liboso ya kotinda CV mpe nimero na yo na entreprise oyo.',
          'Please check your explicit consent before sharing your CV and contact details with this company.',
          'Tafadhali kubali kabla ya kushiriki CV na mawasiliano yako na kampuni hii.'
        )
      );
      return;
    }
    if (!currentUser) {
      setApplyErrorMsg(
        tx(
          lang,
          'Connectez-vous à votre compte NAYOpro pour postuler et suivre votre candidature en toute sécurité.',
          'Kota na compte na yo ya NAYOpro mpo na kopostuler.',
          'Please sign in to your NAYOpro account to apply and track your application safely.',
          'Tafadhali ingia kwenye akaunti yako ya NAYOpro ili kuomba kazi kwa usalama.'
        )
      );
      return;
    }
    setFieldErrors((prev) => ({
      ...prev,
      'job-apply-fullname': '',
      'job-apply-whatsapp': '',
      'job-apply-email': '',
      'job-apply-skills': '',
      'job-apply-presentation': '',
    }));
    await runLocked('job-apply-submit', async () => {
      setApplySubmitting(true);
      try {
        // Validation serveur prioritaire : zéro fausse confirmation si refus (date dépassée, doublon, entreprise non vérifiée, écriture échouée)
        const res = await api.applyToJob(selectedJob.id, {
          fullName,
          whatsapp,
          email: candidateEmail,
          province,
          commune,
          skills,
          desiredTrade: desiredTrade || skills,
          experience,
          presentation,
          cvFileName,
          cvDataUrl,
          passportPhotoDataUrl,
          consentShare: true,
        });
        const matriculeOut = res.jobMatricule;
        setApplyJobMatricule(res.jobMatricule);
        if (res.user) {
          onUserUpdated?.(res.user);
        }

        // Sauvegarde miroir Firestore optionnelle (sans masquer une erreur serveur)
        const candId = `cand_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        saveCandidatEmploiOnline({
          id: candId,
          jobOfferId: selectedJob.id,
          jobTitle: selectedJob.title,
          fullName: fullName.trim(),
          phone: whatsapp.trim(),
          email: candidateEmail.trim(),
          commune: commune || 'Gombe',
          desiredTrade: desiredTrade.trim() || skills.trim() || selectedJob.title,
          experience: experience.trim() || undefined,
          motivation: presentation.trim(),
          cvFileName: cvFileName || undefined,
          cvDataUrl,
          passportPhotoDataUrl,
        }).catch(() => {});

        setApplySuccessMsg(`${tx(lang, 'Candidature confirmée', 'Candidature endimami', 'Application confirmed', 'Ombi limethibitishwa')} - ${formatHeureCongo()}${matriculeOut ? ` · ${tx(lang, 'Matricule', 'Matricule', 'ID', 'Namba')} ${matriculeOut}` : ''}`);
        setShowApplyForm(false);
        setApplyConsentShare(false);
        setSkills('');
        setPresentation('');
        setCvFileName('');
        setCvDataUrl(undefined);
      } catch (err) {
        setApplyErrorMsg(err instanceof Error ? `${tx(lang, 'Erreur :', 'Libunga :', 'Error:', 'Hitilafu:')} ${err.message}` : tx(lang, 'Erreur lors de l’envoi.', 'Libunga ntango ya kotinda.', 'Error sending.', 'Hitilafu wakati wa kutuma.'));
      } finally {
        setApplySubmitting(false);
      }
    });
  };

  const handleAddPortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!portTitle.trim()) {
      errs['port-title'] = tx(lang, 'Titre obligatoire.', 'Kombo ya musala esengeli.', 'Title is required.', 'Kichwa kinahitajika.');
    }
    if (!portDetail.trim()) {
      errs['port-detail'] = tx(lang, 'Description obligatoire.', 'Ndimbola esengeli.', 'Description is required.', 'Maelezo yanahitajika.');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      focusAndShakeField(Object.keys(errs)[0]);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, 'port-title': '', 'port-detail': '' }));
    await runLocked('job-port-add', async () => {
      setPortLoading(true);
      try {
        const res = await api.addPortfolioEntry({
          kind: portKind,
          title: portTitle.trim(),
          detail: portDetail.trim(),
          yearOrDuration: portYear,
        });
        setPortfolioEntries((prev) => [res.entry, ...prev]);
        setPortTitle('');
        setPortDetail('');
      } finally {
        setPortLoading(false);
      }
    });
  };

  const handleDeletePortfolio = async (id: string) => {
    await runLocked(`job-port-del-${id}`, async () => {
      await api.deletePortfolioEntry(id);
      setPortfolioEntries((prev) => prev.filter((item) => item.id !== id));
    });
  };

  const handlePublishJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setJobErrorMsg(null);
    setJobStatusMsg(null);
    const errs: Record<string, string> = {};
    if (!jobTitle.trim()) {
      errs['job-pub-title'] = tx(lang, 'Titre du poste obligatoire.', 'Kombo ya musala esengeli.', 'Job title is required.', 'Jina la nafasi linahitajika.');
    }
    if (!jobDescription.trim()) {
      errs['job-pub-desc'] = tx(lang, 'Description du poste obligatoire.', 'Ndimbola ya musala esengeli.', 'Job description is required.', 'Maelezo ya kazi yanahitajika.');
    }
    if (!jobDeadline) {
      errs['job-pub-deadline'] = tx(lang, 'Date limite obligatoire.', 'Mokolo ya suka esengeli.', 'Deadline is required.', 'Tarehe ya mwisho inahitajika.');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstId = Object.keys(errs)[0];
      setJobErrorMsg(errs[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({
      ...prev,
      'job-pub-title': '',
      'job-pub-desc': '',
      'job-pub-deadline': '',
    }));
    await runLocked('job-pub-submit', async () => {
      try {
        const res = await api.createJob({
          title: jobTitle.trim(),
          type: jobType,
          country: jobCountry.trim() || 'RDC',
          isInternational: jobIsInternational || (jobCountry.trim() || 'RDC').toUpperCase() !== 'RDC',
          conditions: jobConditions.trim() || undefined,
          province: jobProvince,
          commune: jobCommune,
          domain: jobDomain,
          salaryCdf: Number(jobSalaryCdf) || undefined,
          salaryLabel: jobSalary,
          description: jobDescription.trim(),
          skills: jobSkills,
          deadline: jobDeadline,
          positions: jobPositions,
        });
        setJobStatusMsg(res.message);
        setJobTitle('');
        setJobDescription('');
        setJobSkills('');
        setJobConditions('');
        setJobCountry('RDC');
        setJobIsInternational(false);
        onJobSubmitted();
      } catch (err) {
        setJobErrorMsg(
          err instanceof Error
            ? err.message
            : tx(lang, 'Impossible de publier l’offre.', 'Ekoki kobimisa offre te.', 'Unable to publish offer.', 'Imeshindwa kuchapisha tangazo.')
        );
      }
    });
  };

  const isActiveCompany =
    currentUser?.role === 'ENTREPRISE' &&
    currentProvider?.subscriptionStatus === 'ACTIF' &&
    currentProvider?.verified === true;

  return (
    <div id="emploi" className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6 scroll-mt-24">
      {/* En-tête CV / Emploi */}
      <div className="bg-[#0A2A5E] text-white rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-[#00C2A8]">
            {tx(lang, 'NAYOPRO CV & Emploi · Temps réel · 26 Provinces RDC', 'NAYOPRO CV & Misala · Temps réel · Bituka 26 ya RDC', 'NAYOPRO CVs & Jobs · Real-time · 26 DRC Provinces', 'NAYOPRO CV & Ajira · Moja kwa moja · Mikoa 26 ya DRC')}
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl mt-1">
            {tx(lang, 'CV & Offres d’Emploi en RDC', 'Ba CV & Misala na RDC', 'CVs & Job Offers in DRC', 'CV na Nafasi za Kazi DRC')}
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 max-w-2xl">
            {tx(
              lang,
              'Publiez votre CV en 30 secondes pour être visible en direct par toutes les entreprises qui recrutent sur NAYOPRO.',
              'Bimisa CV na yo na mbangu mpo ba entreprises nyonso na NAYOPRO emona yo.',
              'Publish your CV in 30 seconds to appear live for all hiring companies on NAYOPRO.',
              'Chapisha CV yako kwa sekunde 30 ionekane moja kwa moja na kampuni zinazoajiri kwenye NAYOPRO.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setCvErrorMsg(null);
              setShowPublishCvModal(true);
            }}
            className="px-5 py-3 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs sm:text-sm font-black whitespace-nowrap transition-colors min-h-[44px] inline-flex items-center gap-2 shadow-md"
          >
            <Plus className="w-4 h-4" />
            {tx(lang, 'Publier mon CV', 'Tia CV na ngai', 'Publish my CV', 'Chapisha CV yangu')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cvs')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors min-h-[44px] ${
              subTab === 'cvs' ? 'bg-[#00C2A8] text-[#0A2A5E]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {tx(lang, 'Voir les CV', 'Tala ba CV', 'Browse CVs', 'Tazama CV')} ({cvs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('offers')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors min-h-[44px] ${
              subTab === 'offers' ? 'bg-[#00C2A8] text-[#0A2A5E]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {tx(lang, 'Offres', 'Misala', 'Offers', 'Nafasi')} ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('portfolio')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors min-h-[44px] ${
              subTab === 'portfolio' ? 'bg-[#FFC107] text-[#0A2A5E]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {tx(lang, 'Mon Portfolio', 'Portfolio na Ngai', 'My Portfolio', 'Kazi Zangu')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('publish')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors min-h-[44px] ${
              subTab === 'publish' ? 'bg-white text-[#0A2A5E]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {tx(lang, 'Publier une Offre (Entreprise)', 'Kotia Offre (Entreprise)', 'Post a Job (Company)', 'Tangaza Kazi (Kampuni)')}
          </button>
        </div>
      </div>

      {cvSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            {cvSuccessMsg}
          </span>
          <button type="button" onClick={() => setCvSuccessMsg(null)} className="text-xs underline">
            OK
          </button>
        </div>
      )}

      {/* SOUS-VUE 0 : FIL EN DIRECT DES CV (STYLE FACEBOOK / TIKTOK POUR ENTREPRISES & RECRUTEURS) */}
      {subTab === 'cvs' && (
        <section className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={cvSearchQ}
                onChange={(e) => setCvSearchQ(e.target.value)}
                placeholder={tx(lang, 'Rechercher un métier, nom, ville (ex: Plombier, Caissière, Kinshasa)...', 'Luka musala, kombo, engumba...', 'Search trade, name, city...', 'Tafuta kazi, jina, mji...')}
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm focus:border-[#00C2A8] focus:outline-none"
              />
            </div>
            {cvMetiers.length > 0 && (
              <select
                value={cvMetierFilter}
                onChange={(e) => setCvMetierFilter(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-xs font-bold"
                aria-label="Filtrer par métier"
              >
                <option value="all">{tx(lang, 'Tous les métiers', 'Misala nyonso', 'All trades', 'Kazi zote')}</option>
                {cvMetiers.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => {
                setCvErrorMsg(null);
                setShowPublishCvModal(true);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" />
              {tx(lang, 'Publier mon CV', 'Tia CV na ngai', 'Publish my CV', 'Chapisha CV yangu')}
            </button>
          </div>

          {filteredCvs.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <Users className="w-10 h-10 text-[#00C2A8] mx-auto" />
              <h2 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                {tx(lang, 'Aucun CV publié pour le moment', 'CV moko te mpo na sikoyo', 'No CV published yet', 'Hakuna CV iliyochapishwa bado')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {tx(
                  lang,
                  'Soyez parmi les premiers candidats ! Cliquez sur "Publier mon CV" pour apparaître instantanément devant les entreprises.',
                  'Zala wa liboso ! Finika "Tia CV na ngai" mpo ba entreprises emona yo mbala moko.',
                  'Be among the first candidates! Click "Publish my CV" to appear instantly for hiring companies.',
                  'Kuwa miongoni mwa wa kwanza! Bonyeza "Chapisha CV yangu" kuonekana mara moja kwa kampuni.'
                )}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCvErrorMsg(null);
                  setShowPublishCvModal(true);
                }}
                className="min-h-[44px] px-6 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] font-black text-sm inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                {tx(lang, 'Publier mon CV', 'Tia CV na ngai', 'Publish my CV', 'Chapisha CV yangu')}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCvs.map((cv) => {
                  const initials = (cv.nom || 'CV').slice(0, 2).toUpperCase();
                  const hasDirectPhone = hasCardPhone(cv.whatsapp);
                  const contactUrl = hasDirectPhone
                    ? buildCardWhatsappUrl(
                        cv.whatsapp,
                        `Bonjour ${cv.nom}, une entreprise sur NAYOPRO est intéressée par votre profil (${cv.metier}).`
                      )
                    : '';
                  return (
                    <article
                      key={cv.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3.5 shadow-xs hover:border-[#00C2A8] transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start gap-3">
                          <div className="w-14 h-14 rounded-2xl overflow-hidden bg-[#071A3E] text-[#FFC107] flex items-center justify-center font-display font-black text-base shrink-0 border border-slate-200 dark:border-slate-700">
                            {cv.photoUrl && !failedCvPhotos[cv.id] ? (
                              <img
                                src={cv.photoUrl}
                                alt={cv.nom}
                                referrerPolicy="no-referrer"
                                onError={() => setFailedCvPhotos((p) => ({ ...p, [cv.id]: true }))}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>{initials}</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white truncate">
                              {cv.nom}
                            </h3>
                            <p className="text-sm font-extrabold text-[#00C2A8] truncate">{cv.metier}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                              <span>{cv.ville}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatPubDate(cv.createdAt)}</span>
                            </p>
                          </div>
                        </div>

                        <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3">
                          <p className="font-bold">
                            <Briefcase className="w-3.5 h-3.5 inline mr-1.5 text-[#071A3E] dark:text-[#FFC107]" />
                            {tx(lang, 'Expérience :', 'Boyebi :', 'Experience:', 'Uzoefu:')} {cv.experience}
                          </p>
                          {cv.description && <p className="line-clamp-2 text-slate-600 dark:text-slate-300">{cv.description}</p>}
                          <p className="font-mono-num font-bold text-[#071A3E] dark:text-emerald-300 pt-1">
                            {hasDirectPhone
                              ? `WhatsApp : ${formatWhatsappDisplay(cv.whatsapp)}`
                              : tx(lang, 'Contact : Via la plateforme', 'Boyokani : Na nzela ya plateforme', 'Contact: Via platform', 'Mawasiliano: Kupitia jukwaa')}
                          </p>
                        </div>
                      </div>

                      {hasDirectPhone && contactUrl ? (
                        <a
                          href={contactUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-sm font-black flex items-center justify-center gap-2 transition-colors shadow-xs"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>{tx(lang, 'Contacter', 'Benga', 'Contact', 'Wasiliana')}</span>
                        </a>
                      ) : (
                        <div className="w-full min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-[#071A3E] dark:text-slate-200 text-xs font-black flex items-center justify-center gap-2">
                          <MessageCircle className="w-4 h-4 shrink-0 text-[#00C2A8]" />
                          <span>{tx(lang, 'Contact via la plateforme', 'Boyokani na plateforme', 'Contact via platform', 'Wasiliana kupitia jukwaa')}</span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {hasMoreCvs && onLoadMoreCvs && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={onLoadMoreCvs}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-black text-xs sm:text-sm shadow-sm transition-colors"
                  >
                    {tx(lang, 'Charger 20 CV suivants', 'Tala ba CV 20 mosusu', 'Load 20 more CVs', 'Pakia CV 20 zaidi')}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* FORMULAIRE IMMÉDIAT "JE CHERCHE UN EMPLOI" */}
      <form
        noValidate
        onSubmit={handleDirectCandidateSubmit}
        className="bg-white rounded-3xl border border-[#00C2A8]/50 p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E]">
              {tx(lang, 'Je cherche un emploi à Kinshasa — Candidature Immédiate', 'Nazali koluka musala na Kinshasa — Candidature ya mbangu', 'Looking for a job in Kinshasa — Instant Application', 'Natafuta kazi Kinshasa — Maombi ya Haraka')}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {tx(lang, 'Déposez votre profil en 1 minute : visible par les entreprises qui recrutent et l’administration NAYOPRO.', 'Tia profil na yo na minuti 1 : ba entreprises oyo elukaka bato bakomona yango.', 'Submit your profile in 1 minute: visible to hiring companies and NAYOPRO team.', 'Wasilisha wasifu wako kwa dakika 1: utaonekana na kampuni zinazoajiri.')}
            </p>
          </div>
          {applyJobMatricule && (
            <span className="px-3 py-1 rounded-xl bg-[#0A2A5E] text-[#FFC107] font-mono-num text-xs font-extrabold">
              {applyJobMatricule}
            </span>
          )}
        </div>

        {directSuccessMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-extrabold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{directSuccessMsg}</span>
          </div>
        )}
        {directErrorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-700 text-xs font-extrabold">
            {directErrorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="job-direct-fullname" className="block text-xs font-bold text-slate-700 mb-1">
              {tx(lang, 'Nom complet *', 'Kombo mobimba *', 'Full name *', 'Jina kamili *')}
            </label>
            <input
              id="job-direct-fullname"
              type="text"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, 'job-direct-fullname': '' }));
              }}
              placeholder={tx(lang, 'Ex. Sarah Mbemba', 'Ndakisa: Sarah Mbemba', 'e.g. Sarah Mbemba', 'Mfano: Sarah Mbemba')}
              className={fieldErrorClass(
                Boolean(fieldErrors['job-direct-fullname']),
                'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
              )}
            />
            <FieldErrorText message={fieldErrors['job-direct-fullname']} />
          </div>
          <div>
            <label htmlFor="job-direct-whatsapp" className="block text-xs font-bold text-slate-700 mb-1">
              {tx(lang, 'Téléphone / WhatsApp *', 'Téléphone / WhatsApp *', 'Phone / WhatsApp *', 'Simu / WhatsApp *')}
            </label>
            <input
              id="job-direct-whatsapp"
              type="tel"
              required
              value={whatsapp}
              onChange={(e) => {
                setWhatsapp(e.target.value);
                setFieldErrors((prev) => ({ ...prev, 'job-direct-whatsapp': '' }));
              }}
              placeholder="+243 8XX XXX XXX"
              className={fieldErrorClass(
                Boolean(fieldErrors['job-direct-whatsapp']),
                'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
              )}
            />
            <FieldErrorText message={fieldErrors['job-direct-whatsapp']} />
          </div>
          <div>
            <label htmlFor="job-direct-email" className="block text-xs font-bold text-slate-700 mb-1">
              {tx(lang, 'Email obligatoire *', 'Email esengeli *', 'Required Email *', 'Barua pepe *')}
            </label>
            <input
              id="job-direct-email"
              type="email"
              required
              value={candidateEmail}
              onChange={(e) => {
                setCandidateEmail(e.target.value);
                setFieldErrors((prev) => ({ ...prev, 'job-direct-email': '' }));
              }}
              placeholder={tx(lang, 'nom@exemple.com', 'kombo@ndakisa.com', 'name@example.com', 'jina@mfano.com')}
              className={fieldErrorClass(
                Boolean(fieldErrors['job-direct-email']),
                'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
              )}
            />
            <FieldErrorText message={fieldErrors['job-direct-email']} />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {tx(lang, 'Commune (Kinshasa) *', 'Commune (Kinshasa) *', 'Area (Kinshasa) *', 'Eneo (Kinshasa) *')}
            </label>
            <select
              value={commune}
              onChange={(e) => setCommune(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {KINSHASA_COMMUNES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="job-direct-trade" className="block text-xs font-bold text-slate-700 mb-1">
              {tx(lang, 'Métier souhaité *', 'Musala olingi *', 'Desired job *', 'Kazi unayotaka *')}
            </label>
            <input
              id="job-direct-trade"
              type="text"
              required
              value={desiredTrade}
              onChange={(e) => {
                setDesiredTrade(e.target.value);
                setFieldErrors((prev) => ({ ...prev, 'job-direct-trade': '' }));
              }}
              placeholder={tx(lang, 'Ex. Caissière, Chauffeur, Électricien...', 'Ndakisa: Caissière, Chauffeur, Électricien...', 'e.g. Cashier, Driver, Electrician...', 'Mfano: Keshia, Dereva, Fundi umeme...')}
              className={fieldErrorClass(
                Boolean(fieldErrors['job-direct-trade']),
                'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
              )}
            />
            <FieldErrorText message={fieldErrors['job-direct-trade']} />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {tx(lang, 'Expérience', 'Boyebi ya musala', 'Experience', 'Uzoefu')}
            </label>
            <input
              type="text"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder={tx(lang, 'Ex. 2 ans en boutique, Débutant motivé...', 'Ndakisa: Mbula 2 na boutique...', 'e.g. 2 years in retail, Motivated beginner...', 'Mfano: Miaka 2 dukani...')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {tx(lang, 'Motivation / Présentation', 'Posa / Bolakisi', 'Motivation / Introduction', 'Motisha / Utambulisho')}
          </label>
          <textarea
            rows={2}
            value={presentation}
            onChange={(e) => setPresentation(e.target.value)}
            placeholder={tx(lang, 'Décrivez brièvement vos compétences et disponibilités...', 'Limbola na mokuse makoki na yo...', 'Briefly describe your skills and availability...', 'Eleza kwa ufupi ujuzi wako...')}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0A2A5E] bg-slate-50 hover:bg-slate-100 cursor-pointer">
            <Upload className="w-4 h-4 text-[#00C2A8]" />
            <span>
              {cvFileName
                ? `CV : ${cvFileName}`
                : tx(lang, 'Joindre CV (PDF / Image)', 'Tia CV (PDF / Photo)', 'Attach CV (PDF / Image)', 'Ambatanisha CV (PDF / Picha)')}
            </span>
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => handleCvUpload(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0A2A5E] bg-slate-50 hover:bg-slate-100 cursor-pointer">
            <Upload className="w-4 h-4 text-[#FFC107]" />
            <span>
              {passportPhotoDataUrl
                ? tx(lang, 'Photo passeport ajoutée', 'Photo passeport ebakisami', 'Passport photo added', 'Picha ya pasipoti imeongezwa')
                : tx(lang, 'Photo Passeport (optionnel)', 'Photo Passeport (soki olingi)', 'Passport Photo (optional)', 'Picha ya Pasipoti (hiari)')}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handlePassportUpload(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
          <button
            type="submit"
            disabled={applySubmitting || isLocked('job-direct-submit')}
            className="ml-auto min-h-[44px] px-6 rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] disabled:opacity-60 text-[#0A2A5E] text-sm font-extrabold inline-flex items-center justify-center"
          >
            <BusyLabel
              busy={applySubmitting || isLocked('job-direct-submit')}
              label={tx(lang, 'Envoyer ma Candidature', 'Tinda Candidature na ngai', 'Submit My Application', 'Tuma Maombi Yangu')}
              loadingText={tx(lang, 'Chargement...', 'Ezali kobombama...', 'Loading...', 'Inapakia...')}
            />
          </button>
        </div>
      </form>

      {/* CARTE MATRICULE POSTULANT EMPLOI (NAYO-JB) */}
      {(currentUser?.jobMatricule || applyJobMatricule) ? (
        <MatriculeCard
          matricule={currentUser?.jobMatricule || applyJobMatricule || ''}
          roleLabel={tx(lang, 'Postulant Emploi', 'Moluki Musala', 'Job Applicant', 'Mwombaji Kazi')}
          status={currentUser?.jobStatus || 'EN ATTENTE'}
          userName={currentUser?.name}
          compact
        />
      ) : (
        <div className="bg-white rounded-2xl border border-[#00C2A8]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0A2A5E]">
              {tx(lang, 'Devenir Postulant Emploi (Code Matricule NAYO-JB)', 'Kokoma Moluki Musala (Code Matricule NAYO-JB)', 'Become a Job Applicant (NAYO-JB ID Code)', 'Kuwa Mwombaji Kazi (Msimbo wa NAYO-JB)')}
            </p>
            <p className="text-xs text-slate-600">
              {tx(lang, 'Générez votre Code Matricule personnel ou postulez directement à une offre ci-dessous.', 'Salisa Code Matricule na yo to tinda candidature mbala moko na nse.', 'Generate your personal ID Code or apply directly below.', 'Tengeneza Msimbo wako au omba moja kwa moja hapa chini.')}
            </p>
          </div>
          <button
            type="button"
            disabled={generatingCode || isLocked('job-gen-code')}
            onClick={() => void handleGenerateApplicantMatricule()}
            className="px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#00d4b7] disabled:opacity-60 inline-flex items-center justify-center"
          >
            <BusyLabel
              busy={generatingCode || isLocked('job-gen-code')}
              label={tx(lang, 'Obtenir mon Code Postulant (NAYO-JB)', 'Zwa Code Postulant (NAYO-JB)', 'Get my Applicant Code (NAYO-JB)', 'Pata Msimbo wangu (NAYO-JB)')}
              loadingText={tx(lang, 'Chargement...', 'Ezali kosalema...', 'Loading...', 'Inapakia...')}
            />
          </button>
        </div>
      )}

      {/* SOUS-VUE 1 : LISTE DES OFFRES */}
      {subTab === 'offers' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={tx(lang, 'Poste, entreprise, ville, compétence...', 'Musala, entreprise, engumba, mayele...', 'Position, company, city, skill...', 'Nafasi, kampuni, mji, ujuzi...')}
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-300 text-sm focus:border-[#00C2A8] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl h-11">
              {(['all', 'emploi', 'stage'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`flex-1 h-9 rounded-lg text-xs font-bold transition-colors ${
                    kindFilter === k ? 'bg-white text-[#0A2A5E] shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {k === 'all'
                    ? tx(lang, 'Tout', 'Nyonso', 'All', 'Zote')
                    : k === 'emploi'
                      ? tx(lang, 'Emploi', 'Musala', 'Job', 'Ajira')
                      : tx(lang, 'Stage', 'Stage', 'Internship', 'Mafunzo')}
                </button>
              ))}
            </div>

            <select
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-300 px-3 text-sm bg-white"
            >
              <option value="all">{tx(lang, 'Toutes provinces (RDC)', 'Bituka nyonso (RDC)', 'All provinces (DRC)', 'Mikoa yote (DRC)')}</option>
              {DRC_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-300 px-3 text-sm bg-white"
            >
              <option value="all">{tx(lang, 'Tous domaines', 'Makambo nyonso', 'All fields', 'Sekta zote')}</option>
              {domains.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredJobs.map((job) => (
              <div
                key={job.id}
                onClick={() => {
                  setSelectedJob(job);
                  setShowApplyForm(false);
                  setApplySuccessMsg(null);
                  setApplyErrorMsg(null);
                }}
                className="text-left bg-white rounded-2xl border border-slate-200 hover:border-[#00C2A8] p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#0A2A5E] text-[#FFC107] font-display font-extrabold text-base flex items-center justify-center shrink-0">
                      {job.companyLogoKey || (job.companyName ? job.companyName.trim().charAt(0).toUpperCase() : 'N')}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-base text-slate-900 leading-snug">{job.title}</h2>
                      <p className="text-xs font-medium text-slate-600 truncate mt-0.5">{job.companyName}</p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1.5">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                      <span>
                        {job.province ? `${job.province} · ` : ''}
                        {job.commune} · {formatJobType(job.type)}
                      </span>
                    </p>
                    {(() => {
                      const salCdf = job.salaryCdf ?? extractCdfFromLabel(job.salaryLabel);
                      return salCdf ? (
                        <MultiPrice amountCdf={salCdf} size="sm" />
                      ) : (
                        <p className="font-mono-num font-bold text-[#0A2A5E]">{job.salaryLabel}</p>
                      );
                    })()}
                    <p className="flex items-center gap-1.5 text-slate-500">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>
                        {tx(lang, 'Date limite :', 'Mokolo ya suka :', 'Deadline:', 'Mwisho:')} {job.deadline}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0A2A5E]">
                    <span>
                      {job.positions} {tx(lang, 'place(s)', 'esika', 'position(s)', 'nafasi')}
                    </span>
                    <span className="text-[#00C2A8]">
                      {tx(lang, 'Voir l’offre →', 'Tala offre →', 'View offer →', 'Ona tangazo →')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedJob(job);
                        setShowApplyForm(true);
                        setApplySuccessMsg(null);
                        setApplyErrorMsg(null);
                      }}
                      className="flex-1 min-h-[38px] rounded-xl bg-[#0A2A5E] text-white text-xs font-extrabold px-3 hover:opacity-90 transition-opacity"
                    >
                      {tr.jobs_apply_btn}
                    </button>
                    <a
                      href={buildWhatsAppLink(
                        tx(
                          lang,
                          `Bonjour ${job.companyName}, je souhaite postuler pour le poste "${job.title}" (${job.commune}) vu sur NAYOPRO Emploi.`,
                          `Mbote ${job.companyName}, nalingi kotinda dossier mpo na mosala "${job.title}" (${job.commune}) oyo namoni na NAYOPRO Misala.`,
                          `Hello ${job.companyName}, I would like to apply for "${job.title}" (${job.commune}) seen on NAYOPRO Jobs.`,
                          `Habari ${job.companyName}, ningependa kuomba nafasi ya "${job.title}" (${job.commune}) kwenye NAYOPRO Ajira.`
                        ),
                        BRAND_INFO.phoneRaw
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 min-h-[38px] rounded-xl bg-[#25D366] text-white text-xs font-extrabold px-3 inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {tr.btn_whatsapp}
                    </a>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {job.isInternational || (job.country && job.country.toUpperCase() !== 'RDC') ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A2A5E]">
                        <Globe className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {job.country || 'International'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'Offre vérifiée', 'Offre ya solo', 'Verified offer', 'Tangazo lililothibitishwa')}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReportingJobId((prev) => (prev === job.id ? null : job.id));
                        setReportReason('');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:underline"
                    >
                      <Flag className="w-3 h-3" />
                      {tx(lang, 'Signaler', 'Yebisa', 'Report', 'Ripoti')}
                    </button>
                  </div>
                  {reportingJobId === job.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2"
                    >
                      <input
                        type="text"
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        placeholder={tx(lang, 'Motif (arnaque, fausse offre, frais demandés...)', 'Ntina ya koyebisa...', 'Reason (scam, fake offer...)', 'Sababu...')}
                        className="w-full h-9 px-2.5 rounded-lg border border-rose-300 bg-white text-xs"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReportingJobId(null)}
                          className="text-[11px] font-bold text-slate-600 px-2 py-1"
                        >
                          {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
                        </button>
                        <button
                          type="button"
                          disabled={reportSubmitting}
                          onClick={() => void handleReportJobSubmit(job.id)}
                          className="text-[11px] font-extrabold px-3 py-1 rounded-lg bg-rose-600 text-white disabled:opacity-60"
                        >
                          {reportSubmitting ? '...' : tx(lang, 'Envoyer', 'Tinda', 'Send', 'Tuma')}
                        </button>
                      </div>
                    </div>
                  )}
                  {reportFeedback?.jobId === job.id && (
                    <p
                      onClick={(e) => e.stopPropagation()}
                      className={`text-[11px] font-bold ${reportFeedback.isError ? 'text-rose-700' : 'text-emerald-700'}`}
                    >
                      {reportFeedback.text}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SOUS-VUE 2 : MON PORTFOLIO SKILLS TO JOBS */}
      {subTab === 'portfolio' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form noValidate onSubmit={handleAddPortfolio} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit">
            <h2 className="font-display font-bold text-lg text-[#0A2A5E]">
              {tx(lang, 'Enrichir Mon Portfolio', 'Kobakisa na Portfolio', 'Enrich My Portfolio', 'Boresha Wasifu Wangu')}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tx(
                lang,
                'Même sans diplôme, valorisez vos compétences pratiques, réalisations, formations et missions déjà effectuées à Kinshasa.',
                'Ata ozali na diplôme te, lakisa mayele na yo, misala osali mpe ba formations na Kinshasa.',
                'Even without a degree, showcase your practical skills, projects, training and completed work in Kinshasa.',
                'Hata bila shahada, onyesha ujuzi wako wa vitendo, miradi, mafunzo na kazi ulizokamilisha Kinshasa.'
              )}
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Catégorie', 'Lolenge', 'Category', 'Aina')}
              </label>
              <select
                value={portKind}
                onChange={(e) => setPortKind(e.target.value as PortfolioEntry['kind'])}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="Compétence">{tx(lang, 'Compétence', 'Mayele', 'Skill', 'Ujuzi')}</option>
                <option value="Réalisation">{tx(lang, 'Réalisation', 'Musala esalemi', 'Project', 'Kazi iliyofanywa')}</option>
                <option value="Formation">{tx(lang, 'Formation suivie', 'Formation', 'Training', 'Mafunzo')}</option>
                <option value="Mission">{tx(lang, 'Mission déjà faite', 'Musala ya liboso', 'Past mission', 'Kazi ya awali')}</option>
              </select>
            </div>

            <div>
              <label htmlFor="port-title" className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Titre', 'Kombo ya musala', 'Title', 'Kichwa')}
              </label>
              <input
                id="port-title"
                type="text"
                required
                value={portTitle}
                onChange={(e) => {
                  setPortTitle(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, 'port-title': '' }));
                }}
                placeholder={tx(lang, 'Ex. Gestion de caisse Mobile Money', 'Ndakisa: Gestion ya Mobile Money', 'e.g. Mobile Money Cashier', 'Mfano: Usimamizi wa Mobile Money')}
                className={fieldErrorClass(
                  Boolean(fieldErrors['port-title']),
                  'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
                )}
              />
              <FieldErrorText message={fieldErrors['port-title']} />
            </div>

            <div>
              <label htmlFor="port-detail" className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Description / Preuve concrète', 'Ndimbola / Elembo', 'Description / Concrete proof', 'Maelezo / Ushahidi halisi')}
              </label>
              <textarea
                id="port-detail"
                rows={3}
                required
                value={portDetail}
                onChange={(e) => {
                  setPortDetail(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, 'port-detail': '' }));
                }}
                placeholder={tx(
                  lang,
                  'Décrivez ce que vous savez faire ou ce que vous avez réalisé...',
                  'Limbola oyo oyebi kosala to oyo osala...',
                  'Describe what you can do or what you have accomplished...',
                  'Eleza unachoweza kufanya au ulichokamilisha...'
                )}
                className={fieldErrorClass(
                  Boolean(fieldErrors['port-detail']),
                  'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
                )}
              />
              <FieldErrorText message={fieldErrors['port-detail']} />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Année ou Durée', 'Mbula to ntango', 'Year or Duration', 'Mwaka au Muda')}
              </label>
              <input
                type="text"
                value={portYear}
                onChange={(e) => setPortYear(e.target.value)}
                placeholder={tx(lang, 'Ex. 2026 ou 6 mois', 'Ndakisa: 2026 to sanza 6', 'e.g. 2026 or 6 months', 'Mfano: 2026 au miezi 6')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={portLoading || isLocked('job-port-add')}
              className="w-full min-h-[44px] rounded-xl bg-[#0A2A5E] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <BusyLabel
                busy={portLoading || isLocked('job-port-add')}
                label={tx(lang, 'Ajouter à mon Portfolio', 'Bakisa na Portfolio', 'Add to my Portfolio', 'Ongeza kwenye Wasifu')}
                loadingText={tx(lang, 'Chargement...', 'Ezali kobakisa...', 'Loading...', 'Inapakia...')}
                icon={<Plus className="w-4 h-4 text-[#00C2A8]" />}
              />
            </button>
          </form>

          <div className="lg:col-span-3 space-y-3">
            <h2 className="font-display font-bold text-lg text-[#0A2A5E]">
              {tx(lang, 'Mon Portfolio — Skills to Jobs', 'Portfolio na Ngai — Skills to Jobs', 'My Portfolio — Skills to Jobs', 'Wasifu Wangu — Skills to Jobs')} ({portfolioEntries.length})
            </h2>
            {portfolioEntries.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                {tx(
                  lang,
                  'Ajoutez votre première compétence ou mission réalisée à gauche.',
                  'Bakisa mayele to musala na yo ya liboso na loboko ya mwasi.',
                  'Add your first skill or completed job on the left.',
                  'Ongeza ujuzi wako wa kwanza au kazi iliyokamilika upande wa kushoto.'
                )}
              </div>
            ) : (
              portfolioEntries.map((item) => (
                <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#00C2A8]">
                      {item.kind} · {item.yearOrDuration}
                    </p>
                    <h3 className="font-display font-bold text-base text-slate-900">{item.title}</h3>
                    <p className="text-sm text-slate-600">{item.detail}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isLocked(`job-port-del-${item.id}`)}
                    onClick={() => void handleDeletePortfolio(item.id)}
                    aria-label={tx(lang, 'Supprimer cet élément', 'Longola eloko oyo', 'Delete item', 'Futa kipengele hiki')}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SOUS-VUE 3 : PUBLIER UNE OFFRE (ENTREPRISE ABONNÉE ACTIVE) */}
      {subTab === 'publish' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-3xl">
          <h2 className="font-display font-bold text-xl text-[#0A2A5E]">
            {tx(lang, 'Publier une Offre d’Emploi / Stage', 'Kotia Offre ya Musala / Stage', 'Post a Job / Internship Offer', 'Tangaza Nafasi ya Kazi / Mafunzo')}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {tx(
              lang,
              'Réservé aux entreprises ayant un abonnement actif (1 mois). Toute offre est vérifiée par l’Admin NAYOPRO avant publication.',
              'Pona ba entreprises oyo efuti abonnement (sanza 1). Offre nyonso etalamaka na Admin NAYOPRO.',
              'Reserved for companies with an active 1-month subscription. All offers are reviewed by NAYOPRO Admin.',
              'Ni kwa kampuni zenye usajili hai (mwezi 1) pekee. Kila tangazo hukaguliwa na Msimamizi wa NAYOPRO.'
            )}
          </p>

          {!isActiveCompany && currentUser?.role !== 'ADMIN' ? (
            <div className="mt-5 p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-sm font-semibold text-[#0A2A5E]">
                {currentUser?.role === 'ENTREPRISE'
                  ? tx(
                      lang,
                      `Votre entreprise doit avoir un abonnement ACTIF (statut : ${currentProvider?.subscriptionStatus || 'EN ATTENTE'}) ET être vérifiée par l’Admin (${currentProvider?.verified ? 'vérifiée' : 'non vérifiée'}) pour publier des offres locales ou internationales.`,
                      `Entreprise na yo esengeli ezala na abonnement ACTIF (${currentProvider?.subscriptionStatus || 'EN ATTENTE'}) mpe endimami na Admin (${currentProvider?.verified ? 'endimami' : 'naino te'}).`,
                      `Your company needs an ACTIVE subscription (${currentProvider?.subscriptionStatus || 'PENDING'}) AND Admin verification (${currentProvider?.verified ? 'verified' : 'unverified'}) to post local or international offers.`,
                      `Kampuni yako inahitaji usajili HAI (${currentProvider?.subscriptionStatus || 'INASUBIRI'}) NA uthibitisho wa Msimamizi.`
                    )
                  : tx(
                      lang,
                      'Connectez-vous ou créez un compte Entreprise avec abonnement actif pour publier des offres.',
                      'Kota to sala compte Entreprise na abonnement actif pona kotia misala.',
                      'Sign in or create a Company account with an active subscription to post job offers.',
                      'Ingia au fungua akaunti ya Kampuni yenye usajili hai ili kutangaza nafasi za kazi.'
                    )}
              </p>
              <div className="flex flex-wrap gap-3">
                {currentUser?.role === 'ENTREPRISE' ? (
                  <button
                    type="button"
                    onClick={onGoToSubscription}
                    className="px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold"
                  >
                    {tx(lang, 'Activer mon abonnement 1 Mois', 'Fungola abonnement 1 Mois', 'Activate 1-Month Subscription', 'Washa Usajili wa Mwezi 1')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToProfile}
                    className="px-4 py-2.5 rounded-xl bg-[#0A2A5E] text-white text-xs font-bold"
                  >
                    {tx(lang, 'Créer / Connecter un compte Entreprise', 'Sala / Kota compte Entreprise', 'Create / Sign In Company Account', 'Unda / Ingia Akaunti ya Kampuni')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form noValidate onSubmit={handlePublishJob} className="mt-5 space-y-4">
              {jobStatusMsg && (
                <div className="p-3.5 rounded-xl bg-[#00C2A8]/15 text-[#0A2A5E] text-xs font-bold">{jobStatusMsg}</div>
              )}
              {jobErrorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 text-red-700 text-xs font-bold">{jobErrorMsg}</div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="job-pub-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Titre du poste', 'Kombo ya musala', 'Job title', 'Jina la nafasi')}
                  </label>
                  <input
                    id="job-pub-title"
                    type="text"
                    required
                    value={jobTitle}
                    onChange={(e) => {
                      setJobTitle(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, 'job-pub-title': '' }));
                    }}
                    placeholder={tx(lang, 'Ex. Caissière, Stagiaire Comptable, Chauffeur', 'Ndakisa: Caissière, Stagiaire, Chauffeur', 'e.g. Cashier, Accounting Intern, Driver', 'Mfano: Keshia, Mwanafunzi Uhasibu, Dereva')}
                    className={fieldErrorClass(
                      Boolean(fieldErrors['job-pub-title']),
                      'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
                    )}
                  />
                  <FieldErrorText message={fieldErrors['job-pub-title']} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Type de contrat', 'Lolenge ya contrat', 'Contract type', 'Aina ya mkataba')}
                  </label>
                  <select
                    value={jobType}
                    onChange={(e) => setJobType(e.target.value as JobOfferType)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                  >
                    <option value="Emploi CDI">{tx(lang, 'Emploi CDI', 'Musala ya libela (CDI)', 'Permanent Job (CDI)', 'Ajira ya Kudumu (CDI)')}</option>
                    <option value="CDD">{tx(lang, 'CDD', 'Contrat ya ntango (CDD)', 'Fixed-term (CDD)', 'Mkataba wa Muda (CDD)')}</option>
                    <option value="Stage">{tx(lang, 'Stage', 'Stage', 'Internship', 'Mafunzo')}</option>
                    <option value="Mission">{tx(lang, 'Mission', 'Mission', 'Contract Mission', 'Kazi Maalum')}</option>
                    <option value="Freelance">Freelance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Pays du poste', 'Ekolo ya musala', 'Job country', 'Nchi ya kazi')}
                  </label>
                  <input
                    type="text"
                    value={jobCountry}
                    onChange={(e) => {
                      const val = e.target.value;
                      setJobCountry(val);
                      if (val.trim() && val.trim().toUpperCase() !== 'RDC') setJobIsInternational(true);
                    }}
                    placeholder="RDC, France, Belgique, Canada..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0A2A5E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={jobIsInternational}
                      onChange={(e) => setJobIsInternational(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 accent-[#00C2A8]"
                    />
                    <Globe className="w-4 h-4 text-[#00C2A8]" />
                    <span>{tx(lang, 'Recrutement international (entreprises vérifiées)', 'Recrutement international', 'International recruitment (verified companies)', 'Uajiri wa kimataifa')}</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tx(lang, 'Conditions (logement, visa, horaires, avantages...)', 'Makambo ya musala', 'Conditions (housing, visa, schedule...)', 'Masharti (makazi, visa, ratiba...)')}
                </label>
                <input
                  type="text"
                  value={jobConditions}
                  onChange={(e) => setJobConditions(e.target.value)}
                  placeholder={tx(lang, 'Ex. Temps plein, transport inclus, contrat local...', 'Ndakisa: Temps plein...', 'e.g. Full time, transport included...', 'Mfano: Muda wote...')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>

              <DrcLocationFields
                province={jobProvince}
                commune={jobCommune}
                onChangeProvince={setJobProvince}
                onChangeCommune={setJobCommune}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Domaine', 'Secteur', 'Field', 'Sekta')}
                  </label>
                  <input
                    type="text"
                    value={jobDomain}
                    onChange={(e) => setJobDomain(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Salaire / Indemnité (CDF)', 'Lifuta (CDF)', 'Salary / Allowance (CDF)', 'Mshahara / Posho (CDF)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={jobSalaryCdf}
                    onChange={(e) => {
                      setJobSalaryCdf(e.target.value);
                      const num = Number(e.target.value);
                      if (num > 0) setJobSalary(`${num.toLocaleString('fr-FR')} CDF / ${tx(lang, 'mois', 'sanza', 'month', 'mwezi')}`);
                    }}
                    placeholder="250000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="job-pub-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  {tx(lang, 'Description du poste', 'Ndimbola ya musala', 'Job description', 'Maelezo ya kazi')}
                </label>
                <textarea
                  id="job-pub-desc"
                  rows={3}
                  required
                  value={jobDescription}
                  onChange={(e) => {
                    setJobDescription(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'job-pub-desc': '' }));
                  }}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['job-pub-desc']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
                  )}
                />
                <FieldErrorText message={fieldErrors['job-pub-desc']} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Compétences (virgules)', 'Mayele (virgules)', 'Skills (comma separated)', 'Ujuzi (koma)')}
                  </label>
                  <input
                    type="text"
                    value={jobSkills}
                    onChange={(e) => setJobSkills(e.target.value)}
                    placeholder={tx(lang, 'Excel, Accueil, Permis B', 'Excel, Boyambi, Permis B', 'Excel, Reception, Driver License', 'Excel, Mapokezi, Leseni B')}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="job-pub-deadline" className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Date limite', 'Mokolo ya suka', 'Deadline', 'Tarehe ya mwisho')}
                  </label>
                  <input
                    id="job-pub-deadline"
                    type="date"
                    required
                    value={jobDeadline}
                    onChange={(e) => {
                      setJobDeadline(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, 'job-pub-deadline': '' }));
                    }}
                    className={fieldErrorClass(
                      Boolean(fieldErrors['job-pub-deadline']),
                      'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm'
                    )}
                  />
                  <FieldErrorText message={fieldErrors['job-pub-deadline']} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Nombre de places', 'Motango ya bisika', 'Number of positions', 'Idadi ya nafasi')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={jobPositions}
                    onChange={(e) => setJobPositions(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLocked('job-pub-submit')}
                className="min-h-[46px] px-6 rounded-xl bg-[#0A2A5E] text-white text-sm font-bold hover:bg-[#0D3678] disabled:opacity-60 inline-flex items-center justify-center"
              >
                <BusyLabel
                  busy={isLocked('job-pub-submit')}
                  label={tx(lang, 'Publier une Offre d’Emploi / Stage', 'Kotia Offre ya Musala / Stage', 'Publish Job / Internship', 'Chapisha Tangazo la Kazi')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kotia...', 'Loading...', 'Inapakia...')}
                />
              </button>
            </form>
          )}
        </div>
      )}

      {/* BANDEAU CONTACT EMPLOI OBLIGATOIRE */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-600">
          <strong className="text-[#0A2A5E]">
            {tx(lang, 'Assistance NAYOPRO Emploi & Stages :', 'Lisungi NAYOPRO Misala & Stages :', 'NAYOPRO Jobs & Internships Support:', 'Msaada wa NAYOPRO Ajira & Mafunzo:')}
          </strong>{' '}
          {tx(
            lang,
            'Besoin d’aide pour votre candidature ou votre recrutement à Kinshasa ?',
            'Oza na posa ya lisungi pona candidature to kozwa bato ya musala na Kinshasa ?',
            'Need help with your application or hiring in Kinshasa?',
            'Unahitaji msaada kwa maombi yako au kuajiri Kinshasa?'
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <a
            href={`tel:+${BRAND_INFO.phoneRaw}`}
            onClick={() =>
              void api.logCall({
                targetName: 'Assistance NAYOPRO Emploi',
                service: 'Emploi & Stages',
                sourceBlock: 'jobs',
                callerName: currentUser?.name,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2A5E] text-white font-bold"
          >
            <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
            {t.callNormalBtn} {BRAND_INFO.phoneDisplay}
          </a>
          <a
            href={buildWhatsAppLink(tr.jobs_whatsapp_help)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00C2A8] text-[#0A2A5E] font-extrabold"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            {t.whatsappBtn} {BRAND_INFO.phoneDisplay}
          </a>
        </div>
      </div>

      {/* MODAL PUBLIER MON CV (COLLECTION FIRESTORE 'cvs') */}
      {showPublishCvModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center pt-safe sm:p-4 sm:pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={(e) => void handlePublishCvSubmit(e)}
            className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-safe sm:p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700 mt-auto sm:my-auto max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-none overflow-y-auto sm:overflow-visible overscroll-contain"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-[#00C2A8] uppercase">NAYOPRO CV · Temps réel</p>
                <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                  {tx(lang, 'Publier mon CV', 'Tia CV na ngai', 'Publish my CV', 'Chapisha CV yangu')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishCvModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cvErrorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                {cvErrorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Nom complet *', 'Kombo mobimba *', 'Full name *', 'Jina kamili *')}
                </label>
                <input
                  type="text"
                  required
                  value={cvNom}
                  onChange={(e) => setCvNom(e.target.value)}
                  placeholder="Ex: Patrick Mukendi"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Métier / Poste *', 'Musala *', 'Trade / Role *', 'Kazi *')}
                </label>
                <input
                  type="text"
                  required
                  value={cvMetier}
                  onChange={(e) => setCvMetier(e.target.value)}
                  placeholder="Ex: Électricien, Caissière, Chauffeur..."
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Expérience *', 'Boyebi ya musala *', 'Experience *', 'Uzoefu *')}
                </label>
                <input
                  type="text"
                  value={cvExperience}
                  onChange={(e) => setCvExperience(e.target.value)}
                  placeholder="Ex: 3 ans, Débutant motivé..."
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Numéro WhatsApp *', 'Nimero ya WhatsApp *', 'WhatsApp number *', 'Nambari ya WhatsApp *')}
                </label>
                <input
                  type="tel"
                  required
                  value={cvWhatsapp}
                  onChange={(e) => setCvWhatsapp(e.target.value)}
                  placeholder="+243 8XX XXX XXX"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Ville / Commune *', 'Engumba / Commune *', 'City / Area *', 'Mji / Eneo *')}
                </label>
                <input
                  type="text"
                  value={cvVille}
                  onChange={(e) => setCvVille(e.target.value)}
                  placeholder="Kinshasa · Gombe"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Photo (Profil)', 'Photo ya Profil', 'Profile Photo', 'Picha ya Wasifu')}
                </label>
                <label className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 flex items-center gap-2 cursor-pointer font-bold text-[#071A3E] dark:text-white">
                  <Upload className="w-4 h-4 text-[#00C2A8] shrink-0" />
                  <span className="truncate">
                    {cvPhotoDataUrl
                      ? tx(lang, 'Photo prête ✓', 'Photo ezali ✓', 'Photo ready ✓', 'Picha tayari ✓')
                      : tx(lang, 'Choisir une photo', 'Pona photo', 'Choose photo', 'Chagua picha')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleCvPhotoUpload(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {cvPhotoDataUrl && (
              <div className="flex items-center gap-3">
                <img src={cvPhotoDataUrl} alt="Aperçu CV" className="w-14 h-14 rounded-2xl object-cover border border-slate-200" />
                <button
                  type="button"
                  onClick={() => setCvPhotoDataUrl('')}
                  className="text-xs font-bold text-red-600 underline"
                >
                  {tx(lang, 'Retirer la photo', 'Longola photo', 'Remove photo', 'Ondoa picha')}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Pays', 'Ekolo', 'Country', 'Nchi')}
                </label>
                <input
                  type="text"
                  value={cvCountry}
                  onChange={(e) => setCvCountry(e.target.value)}
                  placeholder="RDC"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Visibilité du CV *', 'Lolenge ya komona CV *', 'CV visibility *', 'Mwonekano wa CV *')}
                </label>
                <select
                  value={cvVisibility}
                  onChange={(e) => setCvVisibility(e.target.value as CvVisibility)}
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm bg-white"
                >
                  <option value="PRIVE">{tx(lang, 'Privé (moi et Admin uniquement)', 'Privé (ngai na Admin kaka)', 'Private (me & Admin only)', 'Binafsi (mimi na Msimamizi)')}</option>
                  <option value="ENTREPRISES_VERIFIEES">{tx(lang, 'Entreprises vérifiées (avec mon accord)', 'Ba entreprises ya solo', 'Verified companies (with consent)', 'Kampuni zilizothibitishwa')}</option>
                  <option value="ADMIN_UNIQUEMENT">{tx(lang, 'Admin NAYOpro uniquement', 'Admin kaka', 'NAYOpro Admin only', 'Msimamizi pekee')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Compétences (séparées par virgules)', 'Mayele (virgules)', 'Skills (comma separated)', 'Ujuzi (koma)')}
                </label>
                <input
                  type="text"
                  value={cvSkillsInput}
                  onChange={(e) => setCvSkillsInput(e.target.value)}
                  placeholder="Ex: Solaire, Câblage, Excel..."
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Fichier CV (PDF ou photo)', 'Fichier CV (PDF to photo)', 'CV file (PDF or photo)', 'Faili ya CV (PDF au picha)')}
                </label>
                <label className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 flex items-center gap-2 cursor-pointer font-bold text-[#071A3E] dark:text-white">
                  <Upload className="w-4 h-4 text-[#00C2A8] shrink-0" />
                  <span className="truncate">
                    {cvDocFileName
                      ? cvDocFileName
                      : tx(lang, 'Joindre PDF / PNG / JPG', 'Tia PDF / PNG / JPG', 'Attach PDF / PNG / JPG', 'Ambatanisha PDF / JPG')}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => handleCvDocUpload(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                {tx(lang, 'Résumé professionnel (sans numéro privé)', 'Ndimbola ya mosala', 'Professional summary (no private number)', 'Muhtasari wa kazi')}
              </label>
              <textarea
                rows={2}
                value={cvDesc}
                onChange={(e) => setCvDesc(e.target.value)}
                placeholder={tx(lang, 'Ex: Disponible immédiatement, sérieux, permis B...', 'Ndakisa: Nazali libre sikoyo...', 'E.g. Immediately available, reliable...', 'Mfano: Niko tayari sasa hivi...')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={cvConsentShare}
                onChange={(e) => setCvConsentShare(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#00C2A8] shrink-0"
              />
              <span>
                {tx(
                  lang,
                  'J’accepte explicitement le partage de mon CV et de mes coordonnées uniquement avec les entreprises vérifiées si j’ai choisi cette visibilité. Mes CV privés ne sont jamais publics.',
                  'Nandimi na motema moko kokabola CV na ngai kaka na ba entreprises ya solo. CV privé emonanaka libanda te.',
                  'I explicitly consent to share my CV and contact details only with verified companies if I select that visibility. Private CVs are never public.',
                  'Ninakubali wazi kushiriki CV na mawasiliano yangu na kampuni zilizothibitishwa pekee nikichagua chaguo hilo.'
                )}
              </span>
            </label>

            <button
              type="submit"
              disabled={cvSaving}
              className="w-full min-h-[46px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 disabled:opacity-60 text-[#071A3E] font-black text-sm shadow-md"
            >
              {cvSaving
                ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...')
                : tx(lang, 'Enregistrer mon CV en sécurité', 'Bomba CV na ngai na kimia', 'Save my CV securely', 'Hifadhi CV yangu kwa usalama')}
            </button>
          </form>
        </div>
      )}

      {/* MODAL DÉTAIL OFFRE & CANDIDATURE */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 pt-safe">
          <div className="bg-white w-full sm:max-w-2xl max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-slate-200 pb-safe sm:pb-0">
            <div className="px-5 py-4 bg-[#0A2A5E] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-xs text-[#00C2A8] font-semibold">
                  {selectedJob.companyName} · {selectedJob.commune}
                </p>
                <h2 className="font-display font-bold text-lg truncate">{selectedJob.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">{tx(lang, 'Type', 'Lolenge', 'Type', 'Aina')}</p>
                  <p className="font-bold text-[#0A2A5E] mt-0.5">{formatJobType(selectedJob.type)}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">{tx(lang, 'Commune', 'Commune', 'Area', 'Eneo')}</p>
                  <p className="font-bold text-[#0A2A5E] mt-0.5">{selectedJob.commune}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">{tx(lang, 'Rémunération', 'Lifuta', 'Salary', 'Malipo')}</p>
                  {(() => {
                    const salCdf = selectedJob.salaryCdf ?? extractCdfFromLabel(selectedJob.salaryLabel);
                    return salCdf ? (
                      <MultiPrice amountCdf={salCdf} size="xs" className="mt-0.5" />
                    ) : (
                      <p className="font-bold text-[#0A2A5E] font-mono-num mt-0.5">{selectedJob.salaryLabel}</p>
                    );
                  })()}
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500">{tx(lang, 'Places / Limite', 'Bisika / Suka', 'Openings / Deadline', 'Nafasi / Mwisho')}</p>
                  <p className="font-bold text-[#0A2A5E] mt-0.5">
                    {selectedJob.positions} · {selectedJob.deadline}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="font-display font-bold text-sm text-[#0A2A5E] mb-1.5">
                  {tx(lang, 'Description du poste', 'Ndimbola ya musala', 'Job description', 'Maelezo ya kazi')}
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">{selectedJob.description}</p>
              </div>

              <div>
                <h3 className="font-display font-bold text-sm text-[#0A2A5E] mb-1.5">
                  {tx(lang, 'Compétences demandées', 'Mayele esengeli', 'Required skills', 'Ujuzi unaohitajika')}
                </h3>
                <p className="text-sm text-slate-700">{selectedJob.skills.join(' · ')}</p>
              </div>

              {applySuccessMsg && (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8]/30 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[#0A2A5E] shrink-0 mt-0.5" />
                    <p className="text-sm font-semibold text-[#0A2A5E]">{applySuccessMsg}</p>
                  </div>
                  {(applyJobMatricule || currentUser?.jobMatricule) && (
                    <MatriculeCard
                      matricule={applyJobMatricule || currentUser?.jobMatricule || ''}
                      roleLabel={tx(lang, 'Postulant Emploi', 'Moluki Musala', 'Job Applicant', 'Mwombaji Kazi')}
                      status={currentUser?.jobStatus || 'EN ATTENTE'}
                      userName={fullName || currentUser?.name}
                      compact
                    />
                  )}
                </div>
              )}

              {showApplyForm && !applySuccessMsg && (
                <form noValidate onSubmit={handleApplySubmit} className="space-y-3.5 pt-3 border-t border-slate-200">
                  <h3 className="font-display font-bold text-base text-[#0A2A5E]">
                    {tx(lang, 'Formulaire de Candidature', 'Formulaire ya Candidature', 'Application Form', 'Fomu ya Maombi')}
                  </h3>
                  {applyErrorMsg && (
                    <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold">{applyErrorMsg}</div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="job-apply-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Nom complet', 'Kombo mobimba', 'Full name', 'Jina kamili')}
                      </label>
                      <input
                        id="job-apply-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, 'job-apply-fullname': '' }));
                        }}
                        placeholder={tx(lang, 'Ex. Sarah Mbemba', 'Ndakisa: Sarah Mbemba', 'e.g. Sarah Mbemba', 'Mfano: Sarah Mbemba')}
                        className={fieldErrorClass(
                          Boolean(fieldErrors['job-apply-fullname']),
                          'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm'
                        )}
                      />
                      <FieldErrorText message={fieldErrors['job-apply-fullname']} />
                    </div>
                    <div>
                      <label htmlFor="job-apply-whatsapp" className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Téléphone WhatsApp', 'Téléphone WhatsApp', 'WhatsApp phone', 'Simu ya WhatsApp')}
                      </label>
                      <input
                        id="job-apply-whatsapp"
                        type="tel"
                        required
                        value={whatsapp}
                        onChange={(e) => {
                          setWhatsapp(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, 'job-apply-whatsapp': '' }));
                        }}
                        placeholder="+243 ..."
                        className={fieldErrorClass(
                          Boolean(fieldErrors['job-apply-whatsapp']),
                          'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm'
                        )}
                      />
                      <FieldErrorText message={fieldErrors['job-apply-whatsapp']} />
                    </div>
                    <div>
                      <label htmlFor="job-apply-email" className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Email obligatoire *', 'Email esengeli *', 'Required Email *', 'Barua pepe *')}
                      </label>
                      <input
                        id="job-apply-email"
                        type="email"
                        required
                        value={candidateEmail}
                        onChange={(e) => {
                          setCandidateEmail(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, 'job-apply-email': '' }));
                        }}
                        placeholder={tx(lang, 'nom@exemple.com', 'kombo@ndakisa.com', 'name@example.com', 'jina@mfano.com')}
                        className={fieldErrorClass(
                          Boolean(fieldErrors['job-apply-email']),
                          'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm'
                        )}
                      />
                      <FieldErrorText message={fieldErrors['job-apply-email']} />
                    </div>
                  </div>

                  <DrcLocationFields
                    province={province}
                    commune={commune}
                    onChangeProvince={setProvince}
                    onChangeCommune={setCommune}
                  />

                  <div>
                    <label htmlFor="job-apply-skills" className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Vos compétences', 'Mayele na yo', 'Your skills', 'Ujuzi wako')}
                    </label>
                    <input
                      id="job-apply-skills"
                      type="text"
                      required
                      value={skills}
                      onChange={(e) => {
                        setSkills(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, 'job-apply-skills': '' }));
                      }}
                      placeholder={tx(lang, 'Excel, Caisse, Permis B...', 'Excel, Kesi, Permis B...', 'Excel, Cashier, Driver License...', 'Excel, Keshia, Leseni B...')}
                      className={fieldErrorClass(
                        Boolean(fieldErrors['job-apply-skills']),
                        'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm'
                      )}
                    />
                    <FieldErrorText message={fieldErrors['job-apply-skills']} />
                  </div>

                  <div>
                    <label htmlFor="job-apply-presentation" className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Présentation rapide', 'Bolakisi ya mokuse', 'Short introduction', 'Utambulisho mfupi')}
                    </label>
                    <textarea
                      id="job-apply-presentation"
                      rows={3}
                      required
                      value={presentation}
                      onChange={(e) => {
                        setPresentation(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, 'job-apply-presentation': '' }));
                      }}
                      placeholder={tx(
                        lang,
                        'Expliquez votre motivation et votre expérience...',
                        'Limbola posa na yo mpe boyebi na yo...',
                        'Explain your motivation and experience...',
                        'Eleza motisha na uzoefu wako...'
                      )}
                      className={fieldErrorClass(
                        Boolean(fieldErrors['job-apply-presentation']),
                        'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm'
                      )}
                    />
                    <FieldErrorText message={fieldErrors['job-apply-presentation']} />
                  </div>

                  <div>
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0A2A5E] bg-slate-50 hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-4 h-4 text-[#00C2A8]" />
                      <span>
                        {cvFileName
                          ? `CV : ${cvFileName}`
                          : tx(lang, 'Joindre mon CV PDF / Photo', 'Tia CV PDF / Photo', 'Attach my CV PDF / Image', 'Ambatanisha CV PDF / Picha')}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg,image/webp"
                        onChange={(e) => handleCvUpload(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyConsentShare}
                      onChange={(e) => setApplyConsentShare(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#00C2A8] shrink-0"
                    />
                    <span>
                      {tx(
                        lang,
                        'Je donne mon consentement explicite pour partager mon CV et mes coordonnées avec cette entreprise vérifiée pour cette candidature.',
                        'Nandimi kotinda CV mpe nimero na ngai na entreprise oyo ya solo.',
                        'I explicitly consent to share my CV and contact details with this verified company for this application.',
                        'Ninakubali wazi kushiriki CV na mawasiliano yangu na kampuni hii iliyothibitishwa.'
                      )}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={applySubmitting || isLocked('job-apply-submit')}
                    className="w-full min-h-[46px] rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-sm font-extrabold hover:bg-[#00d4b7] disabled:opacity-60 inline-flex items-center justify-center"
                  >
                    <BusyLabel
                      busy={applySubmitting || isLocked('job-apply-submit')}
                      label={tx(lang, 'Envoyer ma candidature', 'Tinda candidature na ngai', 'Submit my application', 'Tuma maombi yangu')}
                      loadingText={tx(lang, 'Chargement...', 'Ezali kotindama...', 'Loading...', 'Inapakia...')}
                    />
                  </button>
                </form>
              )}
            </div>

            {!showApplyForm && !applySuccessMsg && (
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap gap-2">
                <a
                  href={`tel:+${BRAND_INFO.phoneRaw}`}
                  onClick={() =>
                    void api.logCall({
                      targetName: selectedJob.companyName,
                      service: selectedJob.title,
                      sourceBlock: 'jobs_modal',
                      callerName: currentUser?.name,
                    })
                  }
                  className="min-h-[46px] px-4 rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-slate-800"
                >
                  <Phone className="w-4 h-4 text-[#00C2A8]" />
                  {t.callNormalBtn}
                </a>
                <button
                  type="button"
                  onClick={() => setShowApplyForm(true)}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#0A2A5E] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0D3678]"
                >
                  <FileText className="w-4 h-4 text-[#00C2A8]" />
                  {tx(lang, 'Postuler Maintenant', 'Postuler Sikoyo', 'Apply Now', 'Omba Sasa')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
