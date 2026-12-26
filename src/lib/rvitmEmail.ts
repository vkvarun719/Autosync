export function isValidRvitmEmail(email: string): boolean {
  const cleanEmail = email.toLowerCase().trim()
  const devEmail = process.env.SMTP_USER?.toLowerCase().trim()

  if (devEmail && cleanEmail === devEmail) {
    return true
  }

  return /^rvit25bai[a-z0-9]{3}\.rvitm@rvei\.edu\.in$/.test(cleanEmail)
}
