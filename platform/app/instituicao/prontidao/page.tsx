import React from "react";
import { redirect } from "next/navigation";
import { getB2BUserContext } from "@/lib/b2b/auth";
import { createClient } from "@/lib/supabase/server";
import ProntidaoClient from "./ProntidaoClient";
import {
  DEFAULT_READINESS_CONFIG,
  calculateClassReadinessDistribution,
  type ReadinessConfig,
  type StudentReadinessInput,
} from "@/lib/b2b/readiness";

export default async function ProntidaoPage() {
  const context = await getB2BUserContext();

  if (!context?.institution?.id) {
    redirect("/login");
  }

  const institution = context.institution;
  const instSettings = (institution.settings || {}) as {
    readiness?: Partial<ReadinessConfig>;
  };
  const readinessRaw = instSettings.readiness;

  const config: ReadinessConfig = {
    volumeRuleEnabled: readinessRaw?.volumeRuleEnabled ?? DEFAULT_READINESS_CONFIG.volumeRuleEnabled,
    minQuestionsYear: readinessRaw?.minQuestionsYear ?? DEFAULT_READINESS_CONFIG.minQuestionsYear,
    consistencyRuleEnabled: readinessRaw?.consistencyRuleEnabled ?? DEFAULT_READINESS_CONFIG.consistencyRuleEnabled,
    minScorePercent: readinessRaw?.minScorePercent ?? DEFAULT_READINESS_CONFIG.minScorePercent,
    minExamsCount: readinessRaw?.minExamsCount ?? DEFAULT_READINESS_CONFIG.minExamsCount,
    levelLabels: {
      high: readinessRaw?.levelLabels?.high || DEFAULT_READINESS_CONFIG.levelLabels.high,
      medium: readinessRaw?.levelLabels?.medium || DEFAULT_READINESS_CONFIG.levelLabels.medium,
      low: readinessRaw?.levelLabels?.low || DEFAULT_READINESS_CONFIG.levelLabels.low,
    },
    showToStudents: readinessRaw?.showToStudents ?? DEFAULT_READINESS_CONFIG.showToStudents,
  };

  // Se for aluno e a opção de mostrar estiver desmarcada, redireciona para seu portal
  if (context.role === "aluno" && !config.showToStudents) {
    redirect("/instituicao/aluno");
  }

  const supabase = await createClient();

  // 1. Busca turmas ativas reais da instituição
  let classQuery = supabase
    .from("class_groups")
    .select("id, code, label, period")
    .eq("institution_id", institution.id)
    .order("period", { ascending: true });

  if (context.role === "docente" && context.scopedClassGroupIds.length > 0) {
    classQuery = classQuery.in("id", context.scopedClassGroupIds);
  }

  const { data: dbClasses } = await classQuery;
  const classes = (dbClasses || []).map((c) => ({
    id: c.id,
    label: c.label || c.code || `Turma ${c.period}P`,
    period: c.period || 1,
  }));

  const classIds = classes.map((c) => c.id);
  let rawStudents: StudentReadinessInput[] = [];

  if (classIds.length > 0) {
    // 2. Busca estudantes matriculados nas turmas reais
    const { data: dbEnrollments } = await supabase
      .from("enrollments")
      .select(`
        id,
        student_registration,
        class_group_id,
        institution_members!inner (
          user_id,
          profiles (
            full_name
          )
        )
      `)
      .in("class_group_id", classIds);

    interface EnrollmentRow {
      id: string;
      student_registration: string | null;
      class_group_id: string;
      institution_members:
        | {
            user_id: string;
            profiles: { full_name: string | null } | Array<{ full_name: string | null }> | null;
          }
        | Array<{
            user_id: string;
            profiles: { full_name: string | null } | Array<{ full_name: string | null }> | null;
          }>
        | null;
    }

    interface AttemptRow {
      id: string;
      assessment_id: string;
      student_user_id: string;
      status: string;
      score_percentage: number | null;
      assessments:
        | { id: string; title: string | null; starts_at: string | null }
        | Array<{ id: string; title: string | null; starts_at: string | null }>
        | null;
    }

    const enrollments = (dbEnrollments || []) as unknown as EnrollmentRow[];
    const studentUserIds = Array.from(
      new Set(
        enrollments
          .map((e) => {
            const member = Array.isArray(e.institution_members)
              ? e.institution_members[0]
              : e.institution_members;
            return member?.user_id;
          })
          .filter((id): id is string => Boolean(id))
      )
    );

    if (studentUserIds.length > 0) {
      // 3. Busca tentativas finalizadas reais no banco
      const { data: dbAttempts } = await supabase
        .from("attempts")
        .select(`
          id,
          assessment_id,
          student_user_id,
          status,
          score_percentage,
          assessments!inner ( id, title, starts_at )
        `)
        .in("class_group_id", classIds)
        .eq("status", "finalizada");

      const attemptsByStudent = new Map<
        string,
        Array<{ examId: string; examTitle: string; date: string; scorePercentage: number }>
      >();

      ((dbAttempts || []) as unknown as AttemptRow[]).forEach((a) => {
        if (a.score_percentage === null || a.score_percentage === undefined) return;
        const exam = Array.isArray(a.assessments) ? a.assessments[0] : a.assessments;
        const list = attemptsByStudent.get(a.student_user_id) || [];
        list.push({
          examId: a.assessment_id,
          examTitle: exam?.title || "Avaliação",
          date: exam?.starts_at || new Date().toISOString(),
          scorePercentage: Number(a.score_percentage),
        });
        attemptsByStudent.set(a.student_user_id, list);
      });

      // 4. Busca volume real de questões respondidas no B2C (user_answers no ano corrente)
      const currentYearStart = `${new Date().getFullYear()}-01-01T00:00:00Z`;
      const trainingCountMap = new Map<string, number>();

      for (let i = 0; i < studentUserIds.length; i += 50) {
        const chunk = studentUserIds.slice(i, i + 50);
        const { data: dbUserAnswers } = await supabase
          .from("user_answers")
          .select("user_id")
          .in("user_id", chunk)
          .gte("created_at", currentYearStart);

        (dbUserAnswers || []).forEach((row: { user_id: string }) => {
          trainingCountMap.set(row.user_id, (trainingCountMap.get(row.user_id) || 0) + 1);
        });
      }

      // 5. Monta StudentReadinessInput exclusivamente com dados reais
      rawStudents = enrollments.map((e, idx: number) => {
        const member = Array.isArray(e.institution_members)
          ? e.institution_members[0]
          : e.institution_members;
        const profile = member?.profiles
          ? Array.isArray(member.profiles)
            ? member.profiles[0]
            : member.profiles
          : null;

        const studentUserId = member?.user_id || "";
        const studentName = profile?.full_name || `Estudante ${idx + 1}`;
        const classObj = classes.find((c) => c.id === e.class_group_id);

        return {
          studentUserId,
          studentName,
          registration: e.student_registration || "",
          classGroupId: e.class_group_id,
          classGroupLabel: classObj?.label || "Turma",
          questionsAnsweredCount: trainingCountMap.get(studentUserId) || 0,
          examHistory: attemptsByStudent.get(studentUserId) || [],
        };
      });
    }
  }

  // 6. Calcula distribuições por turma e geral (sem dados fictícios de reserva)
  const distributions = classes.map((c) => {
    const classStudents = rawStudents.filter((s) => s.classGroupId === c.id);
    return calculateClassReadinessDistribution(c.id, c.label, classStudents, config);
  });

  const overallDistribution = calculateClassReadinessDistribution(
    "todas",
    "Todas as Turmas",
    rawStudents,
    config
  );

  return (
    <ProntidaoClient
      institutionName={institution.name}
      config={config}
      classes={classes}
      distributions={distributions}
      allStudents={overallDistribution.students}
      userRole={context.role}
    />
  );
}
