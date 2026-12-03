import { ToastService } from '@features/shared/notifications';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    jest.useFakeTimers();
    service = new ToastService();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('adds messages for each variant', () => {
    service.success('a');
    service.info('b');
    service.warning('c');
    service.danger('d');

    expect(service.messages().map((message) => message.variant)).toEqual(['success', 'info', 'warning', 'danger']);
  });

  it('passes params and supports explicit dismissal', () => {
    service.show('info', 'message.key', { count: 2 });

    const [message] = service.messages();
    expect(message.params).toEqual({ count: 2 });

    service.dismiss(message.id);
    expect(service.messages()).toHaveLength(0);
  });

  it('auto-dismisses messages after the timeout', () => {
    service.success('auto');

    expect(service.messages()).toHaveLength(1);

    jest.advanceTimersByTime(4500);

    expect(service.messages()).toHaveLength(0);
  });

  it('shows one toast per dedupe key', () => {
    service.info('started', { name: 'Foto.jpg' }, { dedupeKey: 'notification-started:job-1' });
    service.info('started', { name: 'Foto.jpg' }, { dedupeKey: 'notification-started:job-1' });

    expect(service.messages()).toHaveLength(1);
  });

  it('renders a link action and caps the visible stack', () => {
    service.success(
      'completed',
      {},
      {
        dedupeKey: 'completed:job-1',
        action: { labelKey: 'view.job', link: ['/processing', 'job-1'] },
      },
    );

    expect(service.messages()[0]?.action).toEqual({ labelKey: 'view.job', link: ['/processing', 'job-1'] });

    for (let index = 0; index < 6; index += 1) {
      service.info(`message.${index}`);
    }

    expect(service.messages()).toHaveLength(4);
    expect(service.messages()[0]?.messageKey).toBe('message.2');
  });
});
