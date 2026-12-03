import type { EnvironmentProviders, Provider, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import {
  AccordionComponent,
  AlertComponent,
  AvatarComponent,
  BadgeComponent,
  BreadcrumbsComponent,
  CardComponent,
  ClusterComponent,
  ContainerComponent,
  DialogComponent,
  DividerComponent,
  FooterComponent,
  FormComponent,
  GridComponent,
  HeaderComponent,
  HeadingComponent,
  ImageComponent,
  InlineComponent,
  LanguageSwitcherComponent,
  LinkComponent,
  ListItemComponent,
  ListComponent,
  MainComponent,
  NavComponent,
  PaginationComponent,
  ProgressComponent,
  SectionComponent,
  SheetComponent,
  SkeletonComponent,
  SliderComponent,
  SpacerComponent,
  SpinnerComponent,
  StackComponent,
  TabsComponent,
  TextComponent,
  ThumbnailFilterComponent,
  ToastComponent,
  ToolbarComponent,
  ToolbarItemComponent,
  TooltipComponent,
} from '@shared/ui';

type Inputs = Record<string, unknown>;

interface SmokeCase {
  name: string;
  type: Type<unknown>;
  find?: string;
  inputs?: Inputs;
  providers?: (Provider | EnvironmentProviders)[];
}

const badgeVariants = ['neutral', 'primary', 'success', 'warning', 'danger', 'info'] as const;
const alertVariants = ['info', 'success', 'warning', 'danger'] as const;
const avatarSizes = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const spinnerSizes = ['sm', 'md', 'lg'] as const;
const toastVariants = ['info', 'success', 'warning', 'danger'] as const;
const stackGaps = ['micro', 'tight', 'comfort', 'base', 'flow', 'group', 'section'] as const;

const cases: SmokeCase[] = [
  { name: 'ds-card', type: CardComponent, find: 'div' },
  ...badgeVariants.map((variant): SmokeCase => ({
    name: `ds-badge/${variant}`,
    type: BadgeComponent,
    inputs: { variant },
    find: 'span',
  })),
  ...alertVariants.map((variant): SmokeCase => ({
    name: `ds-alert/${variant}`,
    type: AlertComponent,
    inputs: { variant, title: 'Atenção' },
    find: 'div[role]',
  })),
  { name: 'ds-alert/without-title', type: AlertComponent, find: 'div[role]' },
  { name: 'ds-avatar/src', type: AvatarComponent, inputs: { src: '/a.png', alt: 'A' }, find: 'img' },
  { name: 'ds-avatar/initials', type: AvatarComponent, inputs: { initials: 'MS' }, find: 'span' },
  ...avatarSizes.map((size): SmokeCase => ({
    name: `ds-avatar/size-${size}`,
    type: AvatarComponent,
    inputs: { size },
    find: 'span',
  })),
  ...(['horizontal', 'vertical'] as const).map((orientation): SmokeCase => ({
    name: `ds-divider/${orientation}`,
    type: DividerComponent,
    inputs: { orientation },
    find: 'div[role="separator"]',
  })),
  ...(['line', 'circle', 'rect'] as const).map((shape): SmokeCase => ({
    name: `ds-skeleton/${shape}`,
    type: SkeletonComponent,
    inputs: { shape },
    find: 'div[aria-hidden="true"]',
  })),
  {
    name: 'ds-progress/value',
    type: ProgressComponent,
    inputs: { value: 40 },
    find: '[role="progressbar"]',
  },
  {
    name: 'ds-progress/indeterminate',
    type: ProgressComponent,
    inputs: { indeterminate: true },
    find: '.animate-pulse',
  },
  ...spinnerSizes.map((size): SmokeCase => ({
    name: `ds-spinner/${size}`,
    type: SpinnerComponent,
    inputs: { size, label: 'Carregando' },
    find: 'span[role="status"]',
  })),
  { name: 'ds-tooltip', type: TooltipComponent, inputs: { content: 'dica' }, find: 'div[role="tooltip"]' },
  { name: 'ds-accordion', type: AccordionComponent, find: 'div' },
  ...toastVariants.map((variant): SmokeCase => ({
    name: `ds-toast/${variant}`,
    type: ToastComponent,
    inputs: { variant },
    find: 'div[role="status"]',
  })),
  { name: 'ds-toolbar', type: ToolbarComponent, find: 'div' },
  { name: 'ds-toolbar-item/idle', type: ToolbarItemComponent, find: 'button' },
  {
    name: 'ds-toolbar-item/active-disabled',
    type: ToolbarItemComponent,
    inputs: { active: true, disabled: true, label: 'Home' },
    find: 'button[disabled]',
  },
  { name: 'ds-tabs', type: TabsComponent, find: '[role="tablist"]' },
  { name: 'ds-breadcrumbs', type: BreadcrumbsComponent, find: 'nav ol' },
  {
    name: 'ds-pagination',
    type: PaginationComponent,
    inputs: { currentPage: 1, totalPages: 4 },
    find: 'button[aria-label="Próxima página"]',
  },
  { name: 'ds-dialog', type: DialogComponent, inputs: { open: true, ariaLabelledby: 'dlg' }, find: '[role="dialog"]' },
  { name: 'ds-sheet', type: SheetComponent, inputs: { open: true, side: 'left' }, find: '[role="dialog"]' },
  { name: 'ds-slider', type: SliderComponent, inputs: { value: 25 }, find: '[role="slider"]' },
  {
    name: 'ds-thumbnail-filter',
    type: ThumbnailFilterComponent,
    inputs: { imageSrc: '/thumb.png', label: 'Todas', alt: 'Todas', selected: true },
    find: 'img',
  },
  { name: 'ds-container', type: ContainerComponent, find: 'div.container' },
  { name: 'ds-section', type: SectionComponent, find: 'section' },
  { name: 'ds-section/no-pad', type: SectionComponent, inputs: { pad: false }, find: 'section' },
  { name: 'ds-spacer', type: SpacerComponent, inputs: { size: '2rem' } },

  ...(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const).map((level): SmokeCase => ({
    name: `ds-heading/${level}`,
    type: HeadingComponent,
    inputs: { level },
    find: level,
  })),
  { name: 'ds-heading/size-override', type: HeadingComponent, inputs: { level: 'h2', size: 'h4' }, find: 'h2' },
  { name: 'ds-text/p', type: TextComponent, find: 'p' },
  ...(['span', 'small', 'strong', 'em'] as const).map((tag): SmokeCase => ({
    name: `ds-text/${tag}`,
    type: TextComponent,
    inputs: { tag },
    find: tag,
  })),
  { name: 'ds-link/href', type: LinkComponent, inputs: { href: '#top' }, find: 'a' },
  { name: 'ds-link/to', type: LinkComponent, inputs: { to: '/' }, find: 'a', providers: [provideRouter([])] },
  { name: 'ds-link/external', type: LinkComponent, inputs: { href: 'https://example.com', external: true }, find: 'a' },
  { name: 'ds-image', type: ImageComponent, inputs: { src: '/logo.svg', alt: 'Logo' }, find: 'img' },
  { name: 'ds-image/decorative', type: ImageComponent, inputs: { src: '/logo.svg', decorative: true }, find: 'img' },
  { name: 'ds-list/ul', type: ListComponent, find: 'ul' },
  { name: 'ds-list/ol', type: ListComponent, inputs: { ordered: true }, find: 'ol' },
  { name: 'ds-list-item', type: ListItemComponent, find: 'li' },
  { name: 'ds-form', type: FormComponent, find: 'form' },
  { name: 'ds-main', type: MainComponent, find: 'main' },
  { name: 'ds-header', type: HeaderComponent, find: 'header' },
  { name: 'ds-nav', type: NavComponent, find: 'nav' },
  { name: 'ds-footer', type: FooterComponent, find: 'footer' },

  ...stackGaps.map((gap): SmokeCase => ({
    name: `ds-stack/gap-${gap}`,
    type: StackComponent,
    inputs: { gap },
    find: 'div',
  })),
  { name: 'ds-stack/align', type: StackComponent, inputs: { align: 'center' }, find: 'div' },
  {
    name: 'ds-inline/justify-between-wrap',
    type: InlineComponent,
    inputs: { justify: 'between', wrap: true },
    find: 'div.flex',
  },
  { name: 'ds-cluster', type: ClusterComponent, inputs: { gap: 'tight', justify: 'center' }, find: 'div' },
  { name: 'ds-grid/cols-3', type: GridComponent, inputs: { cols: 3, gap: 'flow' }, find: 'div' },
  {
    name: 'ds-language-switcher',
    type: LanguageSwitcherComponent,
    find: 'button',
    providers: [provideTranslateService({ fallbackLang: 'pt-BR' })],
  },
];

describe('ds-* smoke rendering', () => {
  it.each(cases)('renders $name', (c) => {
    TestBed.configureTestingModule({ imports: [c.type], providers: c.providers ?? [] });

    const fixture = TestBed.createComponent(c.type);
    for (const [name, value] of Object.entries(c.inputs ?? {})) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host).toBeTruthy();
    if (c.find) {
      expect(host.querySelector(c.find)).toBeTruthy();
    }
  });
});

describe('layout primitives host attributes', () => {
  it('does not leak the align input as a host attribute on ds-inline', () => {
    TestBed.configureTestingModule({ imports: [InlineComponent] });
    const fixture = TestBed.createComponent(InlineComponent);
    fixture.componentRef.setInput('align', 'center');
    fixture.nativeElement.setAttribute('align', 'center');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).hasAttribute('align')).toBe(false);
  });

  it('does not leak the align input as a host attribute on ds-stack', () => {
    TestBed.configureTestingModule({ imports: [StackComponent] });
    const fixture = TestBed.createComponent(StackComponent);
    fixture.componentRef.setInput('align', 'center');
    fixture.nativeElement.setAttribute('align', 'center');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).hasAttribute('align')).toBe(false);
  });
});

describe('PaginationComponent behaviour', () => {
  let fixture: ComponentFixture<PaginationComponent>;
  let emitted: number[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PaginationComponent] }).compileComponents();
    fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('currentPage', 1);
    fixture.componentRef.setInput('totalPages', 5);
    fixture.detectChanges();
    emitted = [];
    fixture.componentInstance.pageChange.subscribe((page) => emitted.push(page));
  });

  const button = (label: string): HTMLButtonElement =>
    fixture.nativeElement.querySelector(`button[aria-label="${label}"]`);

  it('emits pageChange with currentPage + 1 when next is clicked', () => {
    button('Próxima página').click();

    expect(emitted).toEqual([2]);
  });

  it('emits pageChange with currentPage - 1 when previous is clicked', () => {
    fixture.componentRef.setInput('currentPage', 3);
    fixture.detectChanges();

    button('Página anterior').click();

    expect(emitted).toEqual([2]);
  });

  it('does not emit outside the page range', () => {
    button('Página anterior').click();

    expect(emitted).toEqual([]);
    expect(button('Página anterior').disabled).toBe(true);
  });
});
