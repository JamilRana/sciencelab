import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(["ADMIN", "STAFF", "TEACHER", "STUDENT"]);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const { id } = await params;
    const examId = parseInt(id, 10);
    if (isNaN(examId) || examId <= 0) {
      return NextResponse.json({ error: "Invalid exam ID" }, { status: 400 });
    }

    let studentFilterId: number | null = null;
    let studentClass: string | null = null;
    if (auth.user.role === "STUDENT") {
      const student = await prisma.student.findFirst({
        where: {
          OR: [
            { userId: parseInt(auth.user.id, 10) },
            { mobile: auth.user.username },
            { email: auth.user.username },
          ],
        },
        select: { id: true, class: true },
      });
      if (!student) {
        return NextResponse.json({ error: "Student profile not found" }, { status: 404 });
      }
      studentFilterId = student.id;
      studentClass = student.class;
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        subjects: {
          include: {
            marks: {
              where: {
                student: { active: true },
                ...(studentFilterId !== null ? { studentId: studentFilterId } : {}),
              },
              include: {
                student: {
                  select: {
                    id: true,
                    name: true,
                    roll: true,
                    class: true,
                    gender: true,
                    active: true,
                    batch: {
                      select: {
                        id: true,
                        name: true,
                        code: true,
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { subject: "asc" },
        },
      },
    });

    if (!exam) {
      return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    }

    if (studentClass !== null && exam.class !== studentClass) {
      return NextResponse.json({ error: "Forbidden: Class mismatch" }, { status: 403 });
    }

    return NextResponse.json(exam);
  } catch (error) {
    console.error("Error fetching exam:", error);
    return NextResponse.json({ error: "Failed to fetch exam" }, { status: 500 });
  }
}
