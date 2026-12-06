import { describe, expect, it } from "vitest";
import { isBlockedHostname, isPublicAddress, parseImportUrl } from "@/lib/recipe-keeper/safeUrl";

describe("parseImportUrl", () => {
  it("accepts public http(s) links and adds a missing scheme", () => {
    expect(parseImportUrl(" https://www.example.com/pasta ")?.href).toBe("https://www.example.com/pasta");
    expect(parseImportUrl("example.com/pasta")?.href).toBe("https://example.com/pasta");
    expect(parseImportUrl("https://example.com:443/a")?.href).toBe("https://example.com/a");
  });

  it.each([
    "",
    "not a link",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "ftp://example.com",
    "https://user:pass@example.com",
    "https://example.com:8080/",
    "http://localhost:3000",
    "http://localhost/",
    "http://printer.local/",
    "http://metadata.google.internal/",
    "http://intranet/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/",
    "http://192.168.1.1/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00::1]/",
  ])("rejects %j", (input) => {
    expect(parseImportUrl(input)).toBeNull();
  });
});

describe("isBlockedHostname", () => {
  it("blocks local names but not public domains or IPs", () => {
    expect(isBlockedHostname("localhost")).toBe(true);
    expect(isBlockedHostname("router")).toBe(true);
    expect(isBlockedHostname("nas.home.arpa")).toBe(true);
    expect(isBlockedHostname("seriouseats.com")).toBe(false);
    expect(isBlockedHostname("8.8.8.8")).toBe(false);
  });
});

describe("isPublicAddress", () => {
  it.each(["8.8.8.8", "104.18.2.3", "2606:4700::6810:84e5", "[2a00:1450:4001:82f::200e]", "::ffff:8.8.8.8"])(
    "allows %s",
    (address) => expect(isPublicAddress(address)).toBe(true)
  );

  it.each([
    "0.0.0.0",
    "127.0.0.1",
    "10.1.2.3",
    "100.64.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "192.0.2.1",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:10.0.0.1",
    "::ffff:a9fe:a9fe",
    "64:ff9b::7f00:1",
    "fc00::1",
    "fe80::1%en0",
    "ff02::1",
    "2001:db8::1",
    "not-an-ip",
    "1:2:3",
  ])("blocks %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});
