// functions/src/lib/email.ts: AWS SES credential resolution, no-credentials skip, MessageId logging,
// error redaction, throttling retries, and permissive batch sending.
// The SESv2 SDK, React Email renderer, and logger are mocked; no email is ever sent.
import type * as React from "react";

type SendFn = jest.Mock<Promise<unknown>, never[]>;
const LOGGER = require.resolve("../functions/node_modules/firebase-functions/lib/logger/index.js");

interface Credentials {
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
}

interface Loaded {
  sendEmail: (args: {
    credentials?: Credentials;
    to: string | string[];
    subject: string;
    react: React.ReactElement;
    replyTo?: string;
    tag?: string;
  }) => Promise<unknown>;
  sendEmailBatch: (args: {
    credentials?: Credentials;
    messages: Array<{
      to: string | string[];
      subject: string;
      react: React.ReactElement;
      replyTo?: string;
      tag?: string;
    }>;
  }) => Promise<number>;
  send: SendFn;
  SESv2ClientCtor: jest.Mock;
  logger: { info: jest.Mock; warn: jest.Mock; error: jest.Mock };
}

/** Loads a fresh copy of the module so its cached SESv2 client does not leak between tests. */
function load(send: SendFn): Loaded {
  let loaded: Loaded | undefined;
  jest.isolateModules(() => {
    const SESv2ClientCtor = jest.fn(() => ({ send }));
    const SendEmailCommand = jest.fn((input: unknown) => ({ input }));
    const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
    jest.doMock(
      "@aws-sdk/client-sesv2",
      () => ({ SESv2Client: SESv2ClientCtor, SendEmailCommand }),
      {
        virtual: true,
      },
    );
    jest.doMock(
      "@react-email/components",
      () => ({
        render: jest.fn(async (_el: unknown, opts?: { plainText?: boolean }) =>
          opts?.plainText ? "plain text" : "<html>body</html>",
        ),
      }),
      { virtual: true },
    );
    jest.doMock(LOGGER, () => logger);
    const mod = jest.requireActual("../functions/src/lib/email");
    loaded = {
      sendEmail: mod.sendEmail,
      sendEmailBatch: mod.sendEmailBatch,
      send,
      SESv2ClientCtor,
      logger,
    };
  });
  return loaded as Loaded;
}

const element = { type: "div", props: {} } as unknown as React.ReactElement;
const creds: Credentials = { accessKeyId: "AKIA_TEST", secretAccessKey: "SECRET_TEST" };
const savedAccess = process.env.AWS_ACCESS_KEY_ID;
const savedSecret = process.env.AWS_SECRET_ACCESS_KEY;
const savedRegion = process.env.AWS_SES_REGION;

afterEach(() => {
  if (savedAccess === undefined) delete process.env.AWS_ACCESS_KEY_ID;
  else process.env.AWS_ACCESS_KEY_ID = savedAccess;
  if (savedSecret === undefined) delete process.env.AWS_SECRET_ACCESS_KEY;
  else process.env.AWS_SECRET_ACCESS_KEY = savedSecret;
  if (savedRegion === undefined) delete process.env.AWS_SES_REGION;
  else process.env.AWS_SES_REGION = savedRegion;
  jest.dontMock("@aws-sdk/client-sesv2");
  jest.dontMock("@react-email/components");
});

describe("sendEmail (AWS SESv2)", () => {
  it("skips quietly, without creating a client, when no credentials are passed or in the environment", async () => {
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    const m = load(jest.fn());
    await expect(
      m.sendEmail({ to: "a@x.test", subject: "s", react: element }),
    ).resolves.toBeUndefined();
    expect(m.SESv2ClientCtor).not.toHaveBeenCalled();
    expect(m.send).not.toHaveBeenCalled();
    expect(m.logger.warn).toHaveBeenCalledWith(
      "No AWS SES credentials found. Skipping email send.",
    );
  });

  it("falls back to AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY environment variables in us-east-2", async () => {
    process.env.AWS_ACCESS_KEY_ID = "env-key";
    process.env.AWS_SECRET_ACCESS_KEY = "env-secret";
    const m = load(jest.fn(async () => ({ MessageId: "msg1" })));
    await m.sendEmail({ to: "a@x.test", subject: "s", react: element });
    expect(m.SESv2ClientCtor).toHaveBeenCalledWith({
      region: "us-east-2",
      credentials: { accessKeyId: "env-key", secretAccessKey: "env-secret" },
      requestHandler: { connectionTimeout: 2_500 },
    });
  });

  it("passes reply-to and email tags through only when provided", async () => {
    const m = load(jest.fn(async () => ({ MessageId: "msg2" })));
    await m.sendEmail({
      credentials: creds,
      to: "a@x.test",
      subject: "s",
      react: element,
      replyTo: "owner@x.test",
      tag: "low-balance",
    });
    expect(m.send).toHaveBeenCalledWith(
      {
        input: expect.objectContaining({
          ReplyToAddresses: ["owner@x.test"],
          EmailTags: [{ Name: "type", Value: "low-balance" }],
        }),
      },
      { abortSignal: expect.any(AbortSignal) },
    );
  });

  it("prefers explicit credentials, sends from the platform address and returns the SES response", async () => {
    process.env.AWS_ACCESS_KEY_ID = "env-key";
    process.env.AWS_SECRET_ACCESS_KEY = "env-secret";
    const response = { MessageId: "msg1" };
    const m = load(jest.fn(async () => response));
    const result = await m.sendEmail({
      credentials: creds,
      to: ["a@x.test", "b@x.test"],
      subject: "Hello",
      react: element,
    });
    expect(result).toBe(response);
    expect(m.SESv2ClientCtor).toHaveBeenCalledWith({
      region: "us-east-2",
      credentials: { accessKeyId: "AKIA_TEST", secretAccessKey: "SECRET_TEST" },
      requestHandler: { connectionTimeout: 2_500 },
    });
    expect(m.send).toHaveBeenCalledWith(
      {
        input: {
          FromEmailAddress: "Scorpio <hello@scorpioedu.org>",
          Destination: { ToAddresses: ["a@x.test", "b@x.test"] },
          Content: {
            Simple: {
              Subject: { Data: "Hello", Charset: "UTF-8" },
              Body: {
                Html: { Data: "<html>body</html>", Charset: "UTF-8" },
                Text: { Data: "plain text", Charset: "UTF-8" },
              },
            },
          },
        },
      },
      { abortSignal: expect.any(AbortSignal) },
    );
    expect(m.logger.info).toHaveBeenCalledWith(expect.stringContaining("Email sent successfully"), {
      id: "msg1",
    });
  });

  it("reuses one client across calls with the same credentials", async () => {
    const m = load(jest.fn(async () => ({ MessageId: "x" })));
    await m.sendEmail({ credentials: creds, to: "a@x.test", subject: "s", react: element });
    await m.sendEmail({ credentials: creds, to: "b@x.test", subject: "s", react: element });
    expect(m.SESv2ClientCtor).toHaveBeenCalledTimes(1);
    expect(m.send).toHaveBeenCalledTimes(2);
  });

  it("logs only the error name with a masked address, then rethrows", async () => {
    const boom = new RangeError("contains a@x.test");
    const m = load(
      jest.fn(async () => {
        throw boom;
      }),
    );
    await expect(
      m.sendEmail({ credentials: creds, to: "a@x.test", subject: "s", react: element }),
    ).rejects.toBe(boom);
    expect(m.logger.error).toHaveBeenCalledWith("Failed to send email to a***@x.test", {
      error: "RangeError",
    });
  });

  it('logs "unknown" when a non-Error is thrown, then rethrows it', async () => {
    const m = load(
      jest.fn(async () => {
        throw "offline";
      }),
    );
    await expect(
      m.sendEmail({ credentials: creds, to: "a@x.test", subject: "s", react: element }),
    ).rejects.toBe("offline");
    expect(m.logger.error).toHaveBeenCalledWith(expect.any(String), { error: "unknown" });
  });

  it("retries when SES throttles", async () => {
    const throttleErr = Object.assign(new Error("Rate exceeded"), {
      name: "TooManyRequestsException",
    });
    const send = jest
      .fn()
      .mockRejectedValueOnce(throttleErr)
      .mockResolvedValueOnce({ MessageId: "ok" });
    const m = load(send as unknown as SendFn);
    await m.sendEmail({ credentials: creds, to: "a@x.test", subject: "s", react: element });
    expect(send).toHaveBeenCalledTimes(2);
    expect(m.logger.info).toHaveBeenCalledWith(expect.any(String), { id: "ok" });
  });
});

describe("sendEmailBatch (AWS SESv2)", () => {
  const msg = (to: string) => ({ to, subject: "s", react: element });

  it("sends each message permissively and counts accepted emails", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce({ MessageId: "1" })
      .mockRejectedValueOnce(
        Object.assign(new Error("bad address"), {
          name: "BadRequestException",
          $metadata: { attempts: 1, httpStatusCode: 400, requestId: "ses-request" },
        }),
      )
      .mockResolvedValueOnce({ MessageId: "3" });
    const m = load(send as unknown as SendFn);
    const sent = await m.sendEmailBatch({
      credentials: creds,
      messages: [{ ...msg("s1@x.test"), tag: "assignment_new" }, msg("bad@x.test"), msg("s3@x.test")],
    });
    expect(sent).toBe(2);
    expect(send).toHaveBeenCalledTimes(3);
    expect(m.logger.info).toHaveBeenCalledWith("Email accepted by SES", {
      id: "1",
      tag: "assignment_new",
    });
    expect(m.logger.error).toHaveBeenCalledWith("Failed to send email to b***@x.test", {
      error: "BadRequestException",
      attempts: 1,
      status: 400,
      requestId: "ses-request",
    });
  });

  it("sends nothing for an empty class", async () => {
    const send = jest.fn();
    const m = load(send as unknown as SendFn);
    expect(await m.sendEmailBatch({ credentials: creds, messages: [] })).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});
