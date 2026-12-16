import { expect } from 'chai';
import jwt from 'jsonwebtoken';
import { AppError } from '../src/utils/AppError';
import { sanitizeNoteHtml } from '../src/utils/sanitizeNoteHtml';
import { signToken, verifyToken } from '../src/utils/token';

describe('token', () => {
  const secret = process.env.JWT_SECRET as string;

  function expectRejected(token: string): void {
    expect(() => verifyToken(token))
      .to.throw(AppError, 'Your session has expired')
      .with.property('statusCode', 401);
  }

  it('gives back the user id it was signed for', () => {
    const { userId, issuedAt } = verifyToken(signToken(42));
    expect(userId).to.equal(42);
    expect(issuedAt).to.be.closeTo(Date.now() / 1000, 2);
  });

  it('rejects text that is not a token', () => {
    expectRejected('hello');
  });

  it('rejects a token signed with another secret', () => {
    expectRejected(jwt.sign({}, 'some-other-secret-0123456789abcdefgh', { subject: '1' }));
  });

  it('rejects an expired token', () => {
    expectRejected(jwt.sign({}, secret, { subject: '1', expiresIn: -10 }));
  });

  it('rejects a token signed with a different algorithm', () => {
    expectRejected(jwt.sign({}, secret, { subject: '1', algorithm: 'HS512' }));
    expectRejected(jwt.sign({}, '', { subject: '1', algorithm: 'none' }));
  });

  it('rejects a token without a proper user id', () => {
    expectRejected(jwt.sign({}, secret));
    expectRejected(jwt.sign({}, secret, { subject: 'abc' }));
  });
});

describe('sanitizeNoteHtml', () => {
  it('keeps the formatting the editor uses', () => {
    const html = '<h1>Plan</h1><p><strong>bold</strong> <em>italic</em></p><ul><li>one</li></ul>';
    expect(sanitizeNoteHtml(html)).to.equal(html);
  });

  it('removes scripts, images and event handlers', () => {
    const html = '<p onclick="steal()">Hi</p><script>steal()</script><img src="x" onerror="steal()">';
    expect(sanitizeNoteHtml(html)).to.equal('<p>Hi</p>');
  });

  it('removes javascript: links', () => {
    expect(sanitizeNoteHtml('<a href="javascript:steal()">click</a>')).to.not.include('javascript');
  });

  it('makes normal links open safely in a new tab', () => {
    const result = sanitizeNoteHtml('<a href="https://example.com">site</a>');
    expect(result).to.include('href="https://example.com"');
    expect(result).to.include('target="_blank"');
    expect(result).to.include('rel="noopener noreferrer"');
  });
});
