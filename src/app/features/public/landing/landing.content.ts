export interface MetricItem {
  id: string;
  value: string;
  labelKey: string;
}

export interface StepItem {
  id: string;
  icon: 'upload' | 'cpu' | 'sparkles';
  titleKey: string;
  descKey: string;
}

export interface BenefitItem {
  id: string;
  icon: 'zap' | 'shield' | 'layers' | 'users' | 'code' | 'trending';
  titleKey: string;
  descKey: string;
}

export interface TestimonialItem {
  id: string;
  quoteKey: string;
  name: string;
  roleKey: string;
  company: string;
  initials: string;
  resultKey: string;
}

export interface PlanItem {
  id: string;
  nameKey: string;
  priceKey: string;
  periodKey: string;
  featured: boolean;
  ctaKey: string;
  ctaLink: string;
  featuresKeys: string[];
}

export interface FaqItem {
  id: string;
  questionKey: string;
  answerKey: string;
}

export interface NavItem {
  id: string;
  href: string;
  labelKey: string;
}

export interface FooterColumn {
  titleKey: string;
  links: Array<{ labelKey: string; href: string }>;
}

export interface LandingContent {
  metrics: MetricItem[];
  steps: StepItem[];
  benefits: BenefitItem[];
  testimonials: TestimonialItem[];
  plans: PlanItem[];
  faqs: FaqItem[];
  nav: NavItem[];
  footer: FooterColumn[];
}

export const LANDING_CONTENT: LandingContent = {
  metrics: [
    { id: 'accuracy', value: '98%', labelKey: 'landing.metrics.accuracy.label' },
    { id: 'speed', value: '10x', labelKey: 'landing.metrics.speed.label' },
    { id: 'volume', value: '12M+', labelKey: 'landing.metrics.volume.label' },
    { id: 'satisfaction', value: '4.9/5', labelKey: 'landing.metrics.satisfaction.label' },
  ],
  steps: [
    {
      id: 'upload',
      icon: 'upload',
      titleKey: 'landing.steps.upload.title',
      descKey: 'landing.steps.upload.desc',
    },
    {
      id: 'process',
      icon: 'cpu',
      titleKey: 'landing.steps.process.title',
      descKey: 'landing.steps.process.desc',
    },
    {
      id: 'result',
      icon: 'sparkles',
      titleKey: 'landing.steps.result.title',
      descKey: 'landing.steps.result.desc',
    },
  ],
  benefits: [
    {
      id: 'speed',
      icon: 'zap',
      titleKey: 'landing.benefits.speed.title',
      descKey: 'landing.benefits.speed.desc',
    },
    {
      id: 'security',
      icon: 'shield',
      titleKey: 'landing.benefits.security.title',
      descKey: 'landing.benefits.security.desc',
    },
    {
      id: 'formats',
      icon: 'layers',
      titleKey: 'landing.benefits.formats.title',
      descKey: 'landing.benefits.formats.desc',
    },
    {
      id: 'collaboration',
      icon: 'users',
      titleKey: 'landing.benefits.collaboration.title',
      descKey: 'landing.benefits.collaboration.desc',
    },
    {
      id: 'api',
      icon: 'code',
      titleKey: 'landing.benefits.api.title',
      descKey: 'landing.benefits.api.desc',
    },
    {
      id: 'scale',
      icon: 'trending',
      titleKey: 'landing.benefits.scale.title',
      descKey: 'landing.benefits.scale.desc',
    },
  ],
  testimonials: [
    {
      id: 'vestire',
      quoteKey: 'landing.cases.t1.quote',
      name: 'Mariana Alves',
      roleKey: 'landing.cases.t1.role',
      company: 'Vestiré',
      initials: 'MA',
      resultKey: 'landing.cases.t1.result',
    },
    {
      id: 'estudio-nave',
      quoteKey: 'landing.cases.t2.quote',
      name: 'Rafael Costa',
      roleKey: 'landing.cases.t2.role',
      company: 'Estúdio Nave',
      initials: 'RC',
      resultKey: 'landing.cases.t2.result',
    },
    {
      id: 'orbita',
      quoteKey: 'landing.cases.t3.quote',
      name: 'Camila Nunes',
      roleKey: 'landing.cases.t3.role',
      company: 'Órbita Viagens',
      initials: 'CN',
      resultKey: 'landing.cases.t3.result',
    },
  ],
  plans: [
    {
      id: 'free',
      nameKey: 'landing.plans.free.name',
      priceKey: 'landing.plans.free.price',
      periodKey: 'landing.plans.free.period',
      featured: false,
      ctaKey: 'landing.plans.free.cta',
      ctaLink: '/register',
      featuresKeys: [
        'landing.plans.free.f1',
        'landing.plans.free.f2',
        'landing.plans.free.f3',
        'landing.plans.free.f4',
        'landing.plans.free.f5',
      ],
    },
    {
      id: 'pro',
      nameKey: 'landing.plans.pro.name',
      priceKey: 'landing.plans.pro.price',
      periodKey: 'landing.plans.pro.period',
      featured: true,
      ctaKey: 'landing.plans.pro.cta',
      ctaLink: '/register',
      featuresKeys: [
        'landing.plans.pro.f1',
        'landing.plans.pro.f2',
        'landing.plans.pro.f3',
        'landing.plans.pro.f4',
        'landing.plans.pro.f5',
        'landing.plans.pro.f6',
      ],
    },
    {
      id: 'enterprise',
      nameKey: 'landing.plans.enterprise.name',
      priceKey: 'landing.plans.enterprise.price',
      periodKey: 'landing.plans.enterprise.period',
      featured: false,
      ctaKey: 'landing.plans.enterprise.cta',
      ctaLink: 'mailto:contato@pixpro.app',
      featuresKeys: [
        'landing.plans.enterprise.f1',
        'landing.plans.enterprise.f2',
        'landing.plans.enterprise.f3',
        'landing.plans.enterprise.f4',
        'landing.plans.enterprise.f5',
      ],
    },
  ],
  faqs: [
    {
      id: 'editing-skills',
      questionKey: 'landing.faq.q1',
      answerKey: 'landing.faq.a1',
    },
    {
      id: 'processing-time',
      questionKey: 'landing.faq.q2',
      answerKey: 'landing.faq.a2',
    },
    {
      id: 'security',
      questionKey: 'landing.faq.q3',
      answerKey: 'landing.faq.a3',
    },
    {
      id: 'integrations',
      questionKey: 'landing.faq.q4',
      answerKey: 'landing.faq.a4',
    },
    {
      id: 'cancel',
      questionKey: 'landing.faq.q5',
      answerKey: 'landing.faq.a5',
    },
  ],
  nav: [
    { id: 'how', href: '#como-funciona', labelKey: 'landing.nav.how' },
    { id: 'benefits', href: '#beneficios', labelKey: 'landing.nav.benefits' },
    { id: 'cases', href: '#cases', labelKey: 'landing.nav.cases' },
    { id: 'pricing', href: '#planos', labelKey: 'landing.nav.plans' },
    { id: 'faq', href: '#faq', labelKey: 'landing.nav.faq' },
  ],
  footer: [
    {
      titleKey: 'landing.footer.product.title',
      links: [
        { labelKey: 'landing.footer.product.how', href: '#como-funciona' },
        { labelKey: 'landing.footer.product.benefits', href: '#beneficios' },
        { labelKey: 'landing.footer.product.plans', href: '#planos' },
        { labelKey: 'landing.footer.product.faq', href: '#faq' },
      ],
    },
    {
      titleKey: 'landing.footer.account.title',
      links: [
        { labelKey: 'landing.footer.account.signIn', href: '/login' },
        { labelKey: 'landing.footer.account.signUp', href: '/register' },
        { labelKey: 'landing.footer.account.help', href: '#' },
      ],
    },
    {
      titleKey: 'landing.footer.company.title',
      links: [
        { labelKey: 'landing.footer.company.about', href: '#' },
        { labelKey: 'landing.footer.company.privacy', href: '#' },
        { labelKey: 'landing.footer.company.terms', href: '#' },
      ],
    },
  ],
};
