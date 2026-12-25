import { EgpPipe } from './money.pipe';

describe('EgpPipe', () => {
  it('formats financial values as EGP', () => {
    const pipe = new EgpPipe();
    expect(pipe.transform(1234.5)).toContain('1,234.50');
    expect(pipe.transform(1234.5)).toContain('EGP');
  });
});
