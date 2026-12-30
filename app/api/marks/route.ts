// app/api/marks/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAuth(["ADMIN", "STAFF", "TEACHER"]);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const marks = await prisma.mark.findMany({
    include: {
      student: { select: { id: true, name: true, roll: true, class: true } },
      examSubject: {
        include: {
          exam: true,
          teacher: { select: { id: true, name: true } },
        },
      },
    },
  });

  return NextResponse.json(marks);
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(["ADMIN", "STAFF", "TEACHER"]);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }
  const session = { user: auth.user };

  const body = await request.json();
  const examSubjectIdNum = parseInt(body?.examSubjectId, 10);
  const studentIdNum = parseInt(body?.studentId, 10);
  const writtenNum = Number(body?.written);
  const objectiveNum = Number(body?.objective);

  if (
    isNaN(examSubjectIdNum) ||
    isNaN(studentIdNum) ||
    !Number.isFinite(writtenNum) ||
    !Number.isFinite(objectiveNum) ||
    writtenNum < 0 ||
    objectiveNum < 0
  ) {
    return NextResponse.json({ error: "Invalid mark input values." }, { status: 400 });
  }

  const subject = await prisma.examSubject.findUnique({
    where: { id: examSubjectIdNum },
    select: { teacherId: true, totalMark: true },
  });
  if (!subject) {
    return NextResponse.json({ error: "Exam subject not found." }, { status: 404 });
  }
  if (writtenNum + objectiveNum > subject.totalMark) {
    return NextResponse.json(
      { error: `Total marks cannot exceed ${subject.totalMark}.` },
      { status: 400 }
    );
  }

  if (session?.user?.role === "TEACHER") {
    let teacherId = session.user.teacherId;
    if (!teacherId) {
      const teacher = await prisma.teacher.findFirst({
        where: {
          OR: [
            { userId: parseInt(session.user.id, 10) },
            { mobile: session.user.username },
          ],
        },
        select: { id: true },
      });
      teacherId = teacher?.id;
    }
    if (!teacherId || subject.teacherId !== teacherId) {
      return NextResponse.json({ error: "You can only enter marks for your assigned subjects." }, { status: 403 });
    }
    const existing = await prisma.mark.findUnique({
      where: {
        examSubjectId_studentId: {
          examSubjectId: examSubjectIdNum,
          studentId: studentIdNum,
        },
      },
    });
    if (existing) {
      return NextResponse.json({ error: "Teachers cannot edit existing marks." }, { status: 403 });
    }
  }

  const mark = await prisma.mark.upsert({
    where: {
      examSubjectId_studentId: {
        examSubjectId: examSubjectIdNum,
        studentId: studentIdNum,
      },
    },
    update: {
      written: writtenNum,
      objective: objectiveNum,
    },
    create: {
      examSubjectId: examSubjectIdNum,
      studentId: studentIdNum,
      written: writtenNum,
      objective: objectiveNum,
    },
  });

  return NextResponse.json(mark);
}


