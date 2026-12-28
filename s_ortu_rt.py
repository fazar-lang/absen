p = "src/app/ortu/page.tsx"
s = open(p).read()

s = s.replace(
    "      setStudent(foundStudent);\n      await fetchStudentData(foundStudent.id);",
    '      setStudent(foundStudent);\n      try { localStorage.setItem("ortu_session_" + schoolCode, JSON.stringify(foundStudent)); } catch {}\n      await fetchStudentData(foundStudent.id);'
)

s = s.replace(
    "  const clearStudentData = useCallback(() => {\n    setStudent(null);",
    '  const clearStudentData = useCallback(() => {\n    try { localStorage.removeItem("ortu_session_" + schoolCode); } catch {}\n    setStudent(null);'
)

rt_effect = """  useEffect(() => {
    try {
      const saved = localStorage.getItem("ortu_session_" + schoolCode);
      if (saved) {
        const parsed = JSON.parse(saved) as Student;
        if (parsed?.id) {
          setStudent(parsed);
          setSearched(true);
          fetchStudentData(parsed.id);
        }
      }
    } catch {}
  }, [schoolCode, fetchStudentData]);

  useEffect(() => {
    if (!student?.id) return;
    const ch = supabase
      .channel("ortu-live-" + student.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "leave_requests", filter: `student_id=eq.${student.id}` }, () => { fetchStudentData(student.id); })
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance_logs", filter: `student_id=eq.${student.id}` }, () => { fetchStudentData(student.id); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [student?.id, fetchStudentData]);

  const handleSearchStudent"""

assert "  const handleSearchStudent" in s, "handleSearchStudent not found"
s = s.replace("  const handleSearchStudent", rt_effect)

open(p, "w").write(s)
print("OK s_ortu_rt")
