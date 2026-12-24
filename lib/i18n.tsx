"use client";

import { useCallback, useSyncExternalStore } from "react";

export type Lang = "ka" | "en";

const STRINGS = {
  appTitle: { ka: "პროექტების მართვა", en: "Project Management" },
  newProject: { ka: "+ ახალი პროექტი", en: "+ New project" },
  signIn: { ka: "შესვლა", en: "Sign in" },
  signOut: { ka: "გასვლა", en: "Sign out" },
  signInDenied: {
    ka: "ამ ანგარიშს რედაქტირების უფლება არ აქვს.",
    en: "This account doesn't have editing access.",
  },
  signInFailed: {
    ka: "შესვლა ვერ მოხერხდა. სცადეთ ხელახლა.",
    en: "Sign-in failed. Please try again.",
  },
  close: { ka: "დახურვა", en: "Close" },
  loading: { ka: "იტვირთება…", en: "Loading…" },

  statProjects: { ka: "პროექტები", en: "Projects" },
  statProjectsOngoing: {
    ka: "პროექტები: არჩეული / მიმდინარე",
    en: "Projects: selected / ongoing",
  },
  statActive: { ka: "მიმდინარე", en: "Active" },
  statMilestones30: {
    ka: "ჩასაბარებელი დოკუმენტები უახლოეს 30 დღეში",
    en: "Deliverables in next 30 days",
  },
  statOverdue: { ka: "ვადაგადაცილებული", en: "Overdue items" },

  emptyState: {
    ka: "პროექტები ჯერ არ არის. დაამატეთ პირველი პროექტი, რომ გამოჩნდეს განრიგზე.",
    en: "No projects yet. Add your first project to see it on the timeline.",
  },
  hintGuest: {
    ka: "დააწკაპუნეთ პროექტზე განრიგში, რომ მისი თასქები და ჩასაბარებელი დოკუმენტები ნახოთ.",
    en: "Click a project on the timeline to see its tasks and deliverables.",
  },
  hint: {
    ka: "დააწკაპუნეთ პროექტზე განრიგში, რომ მისი თასქები გამოჩნდეს განრიგზე და შეცვალოთ ჩასაბარებელი დოკუმენტები, თასქები და პასუხისმგებელი პირები.",
    en: "Click a project on the timeline to expand its tasks on the chart and edit its deliverables, tasks and responsible people.",
  },

  themeLabel: { ka: "თემა", en: "Theme" },
  themeSystem: { ka: "სისტემური", en: "System" },
  themeLight: { ka: "ნათელი", en: "Light" },
  themeDark: { ka: "მუქი", en: "Dark" },

  viewLabel: { ka: "ხედი", en: "View" },
  view_gantt: { ka: "განრიგი", en: "Gantt" },
  view_board: { ka: "დაფა", en: "Board" },
  view_list: { ka: "სია", en: "List" },
  boardColumnEmpty: { ka: "თასქები არ არის.", en: "No tasks here." },
  categories: { ka: "კატეგორიები", en: "Categories" },
  categoriesHint: {
    ka: "ახალი კატეგორია გამოჩნდება დაფაზე და სიაში, „შესრულებულის“ წინ.",
    en: "New categories appear on the Board and List, before Done.",
  },
  categoryName: { ka: "კატეგორიის სახელი", en: "Category name" },
  newCategoryName: { ka: "ახალი კატეგორიის სახელი", en: "New category name" },
  addCategory: { ka: "დამატება", en: "Add" },
  addCategoryButton: { ka: "კატეგორიის დამატება", en: "Add category" },
  errCategoryExists: {
    ka: "ამ სახელით კატეგორია უკვე არსებობს.",
    en: "A category with this name already exists.",
  },
  confirmDeleteCategory: {
    ka: "წაიშალოს კატეგორია „{name}“? მასში არსებული თასქები ({n}) გადავა „გასაკეთებელში“.",
    en: "Delete the category \"{name}\"? Its tasks ({n}) will move to To do.",
  },
  moveToStatus: {
    ka: "გადატანა სტატუსში „{status}“: {name}",
    en: "Move to {status}: {name}",
  },
  colProject: { ka: "პროექტი", en: "Project" },
  goToToday: { ka: "დღეს", en: "Today" },
  confirmShift: {
    ka: "გადავიტანო პროექტი „{name}“ {days} დღით? მასთან ერთად გადავა {n} ღია თასქი და ჩასაბარებელი დოკუმენტი.",
    en: 'Move project "{name}" by {days} days? {n} open tasks and deliverables move with it.',
  },
  overviewDragHint: {
    ka: "გახსენით სტრიქონი და გადაათრიეთ თასქი სხვა პირზე, რომ გადაანაწილოთ.",
    en: "Open a row and drag a task onto another person to reassign it.",
  },
  contractDrop: { ka: "ან გადმოათრიეთ ფაილი აქ", en: "or drag the file here" },
  dismiss: { ka: "დახურვა", en: "Dismiss" },
  undo: { ka: "გაუქმება", en: "Undo" },
  redo: { ka: "გამეორება", en: "Redo" },
  undone: { ka: "გაუქმდა: {name}", en: "Undone: {name}" },
  redone: { ka: "განმეორდა: {name}", en: "Redone: {name}" },
  projectOrder: { ka: "პროექტების თანმიმდევრობა", en: "project order" },
  undoSkipped: {
    ka: "{n} ელემენტი მას შემდეგ შეიცვალა და ხელუხლებელი დარჩა.",
    en: "{n} changed since then and left as is.",
  },
  showLess: { ka: "ნაკლების ჩვენება", en: "Show less" },
  calendarUndated: {
    ka: "დასრულების თარიღის გარეშე თასქები აქ არ ჩანს: {n}",
    en: "Tasks with no end date are not shown here: {n}",
  },

  dragReorder: {
    ka: "გადაათრიეთ პროექტის გადასაადგილებლად",
    en: "Drag to reorder project",
  },

  export: { ka: "ექსპორტი", en: "Export" },
  exportTitle: { ka: "განრიგის ექსპორტი", en: "Export Gantt chart" },
  exportSelectAll: { ka: "ყველა", en: "All" },
  exportSelectNone: { ka: "არცერთი", en: "None" },
  exportIncludeTasks: { ka: "თასქების ჩართვა", en: "Include tasks" },
  exportAudience: { ka: "ვისთვის", en: "Audience" },
  exportForClient: { ka: "კლიენტისთვის", en: "For Client" },
  exportInternal: { ka: "შიდა გამოყენებისთვის", en: "Internal Use" },
  exportForClientHint: {
    ka: "სტატუსისა და პასუხისმგებელი პირის სვეტების გარეშე.",
    en: "Without the Status and Responsible columns.",
  },
  exportInternalHint: {
    ka: "სტატუსისა და პასუხისმგებელი პირის სვეტებით.",
    en: "With the Status and Responsible columns.",
  },
  exportWorking: { ka: "მზადდება…", en: "Preparing…" },
  errExportNone: {
    ka: "მონიშნეთ მინიმუმ ერთი პროექტი.",
    en: "Select at least one project.",
  },
  errExport: { ka: "ექსპორტი ვერ მოხერხდა.", en: "Export failed." },
  exportGenerated: { ka: "შექმნილია {date}", en: "Generated {date}" },
  exportPage: { ka: "გვ. {n}/{total}", en: "Page {n} of {total}" },
  exportContinued: { ka: "გაგრძელება", en: "cont." },
  colName: { ka: "დასახელება", en: "Name" },
  colStart: { ka: "დაწყება", en: "Start" },
  colEnd: { ka: "დასრულება", en: "End" },
  colDue: { ka: "ვადა", en: "Due" },
  resizeColumn: { ka: "სვეტის სიგანის შეცვლა", en: "Resize column" },
  colPerson: {
    ka: "პასუხისმგებელი / შემსრულებელი",
    en: "Responsible / assignee",
  },

  today: { ka: "დღეს", en: "TODAY" },
  tasksDoneSuffix: { ka: "თასქი შესრულებულია", en: "tasks done" },
  msDone: { ka: "✓ შესრულებულია", en: "✓ Done" },
  msOverdue: { ka: "⚠ ვადაგადაცილებული", en: "⚠ Overdue" },
  msUpcoming: { ka: "მოსალოდნელი", en: "Upcoming" },

  overviewTitle: { ka: "სამუშაოს მიმოხილვა", en: "Work overview" },
  overviewEmpty: { ka: "საჩვენებელი თასქები არ არის.", en: "No tasks to show." },
  overviewHint: {
    ka: "დააწკაპუნეთ სტრიქონზე მისი თასქების სანახავად.",
    en: "Click a row to see its tasks.",
  },
  groupBy: { ka: "დაჯგუფება", en: "Group by" },
  showCompleted: { ka: "დასრულებულების ჩვენება", en: "Show completed" },
  allProjects: { ka: "ყველა პროექტი", en: "All projects" },
  selectAllActive: { ka: "ყველა აქტიურის მონიშვნა", en: "Select all active" },
  filterByProject: { ka: "პროექტის ფილტრი", en: "Filter by project" },
  nProjects: { ka: "{n} პროექტი", en: "{n} projects" },
  showPastProjects: {
    ka: "დასრულებული პროექტების ჩვენება",
    en: "Show past projects",
  },
  noActiveProjects: {
    ka: "აქტიური პროექტები არ არის.",
    en: "No active projects.",
  },
  noDate: { ka: "თარიღის გარეშე", en: "No date" },
  unassigned: { ka: "შემსრულებლის გარეშე", en: "Unassigned" },
  overdueWord: { ka: "ვადაგადაცილებული", en: "Overdue" },

  deadlinesTitle: { ka: "უახლოესი ვადები", en: "Upcoming deadlines" },
  deadlinesEmpty: {
    ka: "უახლოეს 6 კვირაში ვადები არ არის.",
    en: "No deadlines in the next 6 weeks.",
  },
  typeMilestone: { ka: "ჩასაბარებელი დოკუმენტი", en: "Deliverable" },
  typeTask: { ka: "თასქი", en: "Task" },
  moreItems: { ka: "+{n} სხვა", en: "+{n} more" },

  healthTitle: { ka: "პროექტების პროგრესი", en: "Project health" },
  legendTasksDone: { ka: "შესრულებული თასქები", en: "Tasks done" },
  timeElapsed: { ka: "გასული დრო", en: "Time elapsed" },
  daysLeft: { ka: "დარჩენილია {n} დღე", en: "{n} days left" },
  daysOver: { ka: "ვადას გადაცდა {n} დღით", en: "{n} days past end" },
  behindBadge: { ka: "ჩამორჩება", en: "Behind" },

  calendarTitle: {
    ka: "ჩასაბარებელი დოკუმენტების კალენდარი",
    en: "Deliverables calendar",
  },
  prevMonth: { ka: "წინა თვე", en: "Previous month" },
  nextMonth: { ka: "შემდეგი თვე", en: "Next month" },
  byAssignee: { ka: "შემსრულებლების მიხედვით", en: "By assignee" },
  byProject: { ka: "პროექტების მიხედვით", en: "By project" },

  status_planned: { ka: "დაგეგმილი", en: "Planned" },
  status_active: { ka: "მიმდინარე", en: "Active" },
  "status_on-hold": { ka: "შეჩერებული", en: "On hold" },
  status_done: { ka: "დასრულებული", en: "Done" },

  tstatus_todo: { ka: "გასაკეთებელი", en: "To do" },
  "tstatus_in-progress": { ka: "მიმდინარე", en: "In progress" },
  tstatus_done: { ka: "შესრულებული", en: "Done" },

  edit: { ka: "რედაქტირება", en: "Edit" },
  delete: { ka: "წაშლა", en: "Delete" },
  responsiblePrefix: { ka: "პასუხისმგებელი:", en: "Responsible:" },
  taskProgress: { ka: "თასქების პროგრესი", en: "Task progress" },
  doneWord: { ka: "შესრულებულია", en: "done" },
  milestones: { ka: "ჩასაბარებელი დოკუმენტები", en: "Deliverables" },
  tasks: { ka: "თასქები", en: "Tasks" },
  noMilestones: {
    ka: "ჩასაბარებელი დოკუმენტები ჯერ არ არის.",
    en: "No deliverables yet.",
  },
  noTasks: { ka: "თასქები ჯერ არ არის.", en: "No tasks yet." },
  newMilestone: {
    ka: "ახალი ჩასაბარებელი დოკუმენტი",
    en: "New deliverable",
  },
  newTask: { ka: "ახალი თასქი", en: "New task" },
  deliverableTask: { ka: "რომელი თასქის შედეგია", en: "Output of task" },
  deliverableNoTask: { ka: "თასქის გარეშე", en: "No task" },
  assignee: { ka: "შემსრულებელი", en: "Assignee" },
  add: { ka: "დამატება", en: "Add" },
  taskStart: { ka: "თასქის დაწყება", en: "Task start date" },
  taskEnd: { ka: "თასქის დასრულება", en: "Task end date" },
  markProjectDone: { ka: "პროექტის დასრულება", en: "Mark project done" },
  confirmComplete: {
    ka: "დავასრულო პროექტი „{name}“? {n} ღია თასქი და ჩასაბარებელი დოკუმენტი მოინიშნება შესრულებულად.",
    en: 'Mark project "{name}" done? {n} open tasks and deliverables will be marked done.',
  },
  confirmDelete: {
    ka: "წავშალო პროექტი „{name}“ ყველა ჩასაბარებელი დოკუმენტითა და თასქით?",
    en: 'Delete project "{name}" and all its deliverables and tasks?',
  },
  showOptions: { ka: "სიის ჩვენება", en: "Show options" },
  markDone: { ka: "მონიშნე შესრულებულად:", en: "Mark done:" },
  deleteMilestone: {
    ka: "ჩასაბარებელი დოკუმენტის წაშლა:",
    en: "Delete deliverable:",
  },
  deleteTask: { ka: "თასქის წაშლა:", en: "Delete task:" },
  statusOf: { ka: "სტატუსი:", en: "Status of:" },

  formTitleEditTask: { ka: "თასქის რედაქტირება", en: "Edit task" },
  formTitleViewTask: { ka: "თასქი", en: "Task" },
  fieldTaskName: { ka: "თასქის სახელი", en: "Task name" },
  fieldTaskNote: { ka: "შენიშვნა", en: "Note" },
  errTaskRequired: {
    ka: "თასქის სახელი სავალდებულოა.",
    en: "Task name is required.",
  },

  selectTask: { ka: "მონიშნეთ თასქი:", en: "Select task:" },
  selectAllTasks: { ka: "ყველას მონიშვნა", en: "Select all" },
  nSelected: { ka: "მონიშნულია {n}", en: "{n} selected" },
  bulkEdit: { ka: "მონიშნულების რედაქტირება", en: "Edit selected" },
  clearSelection: { ka: "მონიშვნის მოხსნა", en: "Clear selection" },
  copyToDeliverables: {
    ka: "ჩასაბარებელ დოკუმენტებში კოპირება",
    en: "Copy to deliverables",
  },
  copying: { ka: "კოპირდება…", en: "Copying…" },
  copyResult: {
    ka: "შეიქმნა {created}, გამოტოვებულია {skipped}",
    en: "{created} created, {skipped} skipped",
  },
  formTitleBulkEdit: {
    ka: "მონიშნული თასქების რედაქტირება",
    en: "Edit selected tasks",
  },
  bulkHint: {
    ka: "მონიშნეთ ველები, რომელთა შეცვლაც გსურთ ყველა არჩეულ თასქზე. მონიშნული, მაგრამ ცარიელი ველი წაშლის არსებულ მნიშვნელობას.",
    en: "Tick the fields you want to change on every selected task. A ticked but empty field clears that value.",
  },
  bulkApply: { ka: "გამოყენება {n} თასქზე", en: "Apply to {n} tasks" },
  errBulkNoField: {
    ka: "მონიშნეთ სულ მცირე ერთი ველი.",
    en: "Tick at least one field to change.",
  },
  warnInverted: {
    ka: "{n} თასქს დასრულების თარიღი დაწყებაზე ადრე დარჩება.",
    en: "{n} task(s) would end up with an end date before their start date.",
  },

  formTitleNew: { ka: "ახალი პროექტი", en: "New project" },
  formTitleEdit: { ka: "პროექტის რედაქტირება", en: "Edit project" },
  fieldName: { ka: "პროექტის სახელი", en: "Project name" },
  fieldStart: { ka: "დაწყების თარიღი", en: "Start date" },
  fieldEnd: { ka: "დასრულების თარიღი", en: "End date" },
  fieldStatus: { ka: "სტატუსი", en: "Status" },
  fieldResponsible: { ka: "პასუხისმგებელი პირი", en: "Responsible person" },
  fieldTentative: {
    ka: "დაწყების თარიღი დაუდასტურებელია",
    en: "Start date not yet confirmed",
  },
  fieldTentativeHint: {
    ka: "მონიშნეთ, თუ თარიღი სავარაუდოა (მაგ. ხელშეკრულების ხელმოწერას ელოდება). ხანგრძლივობა შენარჩუნდება — დადასტურებისას უბრალოდ გადაწიეთ ორივე თარიღი.",
    en: "Tick if the date is provisional (e.g. awaiting contract signature). Duration is kept — once confirmed, just shift both dates.",
  },
  tentativeBadge: { ka: "თარიღი დაუდასტურებელია", en: "Start TBD" },
  cancel: { ka: "გაუქმება", en: "Cancel" },
  saveChanges: { ka: "შენახვა", en: "Save changes" },
  createProject: { ka: "პროექტის შექმნა", en: "Create project" },
  saving: { ka: "ინახება…", en: "Saving…" },
  errRequired: {
    ka: "სახელი, დაწყების და დასრულების თარიღები სავალდებულოა.",
    en: "Name, start date and end date are required.",
  },
  errDates: {
    ka: "დასრულების თარიღი უნდა იყოს დაწყების თარიღის შემდეგ ან იმავე დღეს.",
    en: "End date must be on or after the start date.",
  },
  errSave: {
    ka: "შენახვისას მოხდა შეცდომა.",
    en: "Something went wrong saving the project.",
  },

  contractPrompt: {
    ka: "გაქვთ ხელმოწერილი ხელშეკრულება?",
    en: "Have a signed contract?",
  },
  uploadContract: { ka: "ხელშეკრულების ატვირთვა", en: "Upload contract" },
  contractTitle: {
    ka: "პროექტის შექმნა ხელშეკრულებიდან",
    en: "Create project from a contract",
  },
  contractPick: {
    ka: "აირჩიეთ ხელშეკრულების ფაილი",
    en: "Choose the contract file",
  },
  contractPickHint: {
    ka: "PDF ან Word (.docx), მაქსიმუმ {mb} მბ. დასკანერებული ხელშეკრულებაც ვარგისია. ფაილი არსად ინახება.",
    en: "PDF or Word (.docx), up to {mb} MB. A scanned contract works too. The file itself is not stored.",
  },
  contractRead: { ka: "წაკითხვა", en: "Read contract" },
  contractReading: { ka: "ხელშეკრულება იკითხება…", en: "Reading the contract…" },
  contractReadingHint: {
    ka: "ჩვეულებრივ ნახევარი წუთი სჭირდება.",
    en: "This usually takes about half a minute.",
  },
  contractReview: {
    ka: "შეამოწმეთ წაკითხული ხელშეკრულება",
    en: "Check what was read from the contract",
  },
  contractReviewHint: {
    ka: "ყველა ველი რედაქტირებადია. პროექტი მხოლოდ „შექმნაზე“ დაჭერის შემდეგ შეიქმნება.",
    en: "Every field is editable. Nothing is saved until you press Create.",
  },
  contractNotes: { ka: "დაშვებები და შენიშვნები", en: "Assumptions and notes" },
  contractSigned: { ka: "ხელმოწერის თარიღი", en: "Signature date" },
  contractRef: { ka: "ხელშეკრულება", en: "Contract" },
  contractConfidenceLow: {
    ka: "ამოკითხვა არასანდოა — გულდასმით შეამოწმეთ ყველა თარიღი.",
    en: "Low confidence in this reading — check every date against the contract.",
  },
  contractDeliverables: {
    ka: "ჩასაბარებელი დოკუმენტები ({n})",
    en: "Deliverables ({n})",
  },
  contractTasks: { ka: "თასქები ({n})", en: "Tasks ({n})" },
  contractNoRows: {
    ka: "ხელშეკრულებიდან ვერაფერი ამოვიკითხე.",
    en: "Nothing was found in the contract.",
  },
  contractRemoveRow: { ka: "სტრიქონის წაშლა:", en: "Remove:" },
  contractAnother: { ka: "სხვა ფაილი", en: "Another file" },
  contractCreate: { ka: "პროექტის შექმნა", en: "Create project" },
  errContractType: {
    ka: "მხოლოდ PDF და Word (.docx) ფაილებია დაშვებული.",
    en: "Only PDF and Word (.docx) files are supported.",
  },
  errContractSize: {
    ka: "ფაილი ძალიან დიდია — მაქსიმუმი {mb} მბ.",
    en: "That file is too large — the limit is {mb} MB.",
  },
  errContractRead: {
    ka: "ხელშეკრულების წაკითხვა ვერ მოხერხდა.",
    en: "Could not read the contract.",
  },
  search: { ka: "ძიება…", en: "Search…" },
  searchLabel: {
    ka: "პროექტების, თასქებისა და ადამიანების ძიება",
    en: "Search projects, tasks and people",
  },
  searchNone: { ka: "ვერაფერი მოიძებნა.", en: "Nothing found." },

  attentionTitle: { ka: "საჭიროებს ყურადღებას", en: "Needs attention" },
  attentionStatus: {
    ka: "სტატუსი არ ემთხვევა ვადებს",
    en: "Status doesn't match",
  },
  issue_allDone: {
    ka: "ყველაფერი შესრულებულია, მაგრამ პროექტი დახურული არ არის",
    en: "All work is done, but the project is still open",
  },
  issue_ended: {
    ka: "ვადა {n} დღის წინ გავიდა, სამუშაო კი დარჩენილია",
    en: "Ended {n} days ago with work still open",
  },
  issue_started: {
    ka: "უკვე დაიწყო, მაგრამ ისევ „დაგეგმილია“",
    en: "Has started but is still marked planned",
  },
  daysLate: { ka: "{n} დღით გადაცილებული", en: "{n} days late" },
  assignTo: { ka: "მიენიჭოს…", en: "Assign to…" },
  changeDates: { ka: "ვადის შეცვლა", en: "Change dates" },

  thisWeek: { ka: "ეს კვირა", en: "This week" },
  nextWeek: { ka: "შემდეგი კვირა", en: "Next week" },
  later: { ka: "მოგვიანებით", en: "Later" },

  myTasks: { ka: "ჩემი თასქები", en: "My tasks" },
  chooseName: { ka: "აირჩიეთ სახელი", en: "Choose your name" },
  myTasksNone: { ka: "ღია თასქები არ არის.", en: "No open tasks." },
  toDashboard: { ka: "მთავარი დაფა", en: "Dashboard" },
  errLoad: {
    ka: "მონაცემების ჩატვირთვა ვერ მოხერხდა.",
    en: "Could not load the data.",
  },

  copyLink: { ka: "ბმულის კოპირება", en: "Copy link" },
  linkCopied: { ka: "ბმული დაკოპირდა.", en: "Link copied." },

  plannedWas: { ka: "თავდაპირველი ვადა: {date}", en: "Originally due {date}" },
  slipDays: { ka: "{n} დღე", en: "{n} days" },
  acceptPlan: { ka: "ახალი ვადების დამტკიცება", en: "Accept new dates" },
  confirmAcceptPlan: {
    ka: "პროექტის „{name}“ ამჟამინდელი ვადები ჩაითვალოს თავდაპირველად? გადაცილების მაჩვენებელი განულდება და ამის გაუქმება შეუძლებელია.",
    en: 'Take the current dates of "{name}" as the original plan? The slip shown resets to zero, and this can\'t be undone.',
  },

  startFrom: { ka: "საფუძველი", en: "Start from" },
  startBlank: { ka: "ცარიელი პროექტი", en: "Blank project" },
  startStandard: { ka: "სტანდარტული ეტაპები", en: "Standard stages" },
  startCopyOf: { ka: "პროექტის ასლი", en: "Copy of a project" },
  startCopyHint: {
    ka: "დაკოპირდება {tasks} თასქი და {deliverables} ჩასაბარებელი დოკუმენტი, ახალ დაწყების თარიღზე გადატანილი ვადებით.",
    en: "Copies {tasks} tasks and {deliverables} deliverables, with their dates moved to the new start.",
  },
  startStandardHint: {
    ka: "შეიქმნება {n} ეტაპი, თანაბრად განაწილებული პროექტის ვადებში.",
    en: "Creates {n} stages, spread evenly over the project's dates.",
  },
  keepAssignees: { ka: "შემსრულებლების შენარჩუნება", en: "Keep assignees" },

  calendarButton: { ka: "Google კალენდარი", en: "Google Calendar" },
  calendarGoogleTitle: { ka: "ვადები Google კალენდარში", en: "Deadlines in Google Calendar" },
  calendarHint: {
    ka: "მხოლოდ პროექტის მენეჯერებისთვის: თითოეულს თავის კალენდარში უჩნდება მასზე მინიჭებული ღია თასქების ვადები და იმ პროექტების ჩასაბარებელი დოკუმენტები, რომლებზეც პასუხისმგებელია. ვადები მხოლოდ პორტალში იცვლება.",
    en: "For project managers only: each gets, in their own calendar, the due dates of their own open tasks and the deliverables of projects they are responsible for. Dates change only in the portal.",
  },
  calendarConnectHint: {
    ka: "მოსაწვევები თქვენი ანგარიშიდან გაიგზავნება. პორტალი მხოლოდ თავის შექმნილ კალენდარს ხედავს. თავიდან ვადები მხოლოდ თქვენთან გამოჩნდება.",
    en: "The invitations come from your account. The portal sees only the calendar it creates. At first the deadlines appear only for you.",
  },
  calendarConnect: { ka: "Google-თან დაკავშირება", en: "Connect Google" },
  calendarAccount: { ka: "ანგარიში: {email}", en: "Account: {email}" },
  calendarCount: {
    ka: "ვადები კალენდარში: {n}. ბოლო განახლება: {when}",
    en: "Deadlines in the calendar: {n}. Last updated: {when}",
  },
  calendarMe: { ka: "ვადები მხოლოდ თქვენს კალენდარშია.", en: "Only the connected account gets deadlines." },
  calendarAll: { ka: "ჩართულია მენეჯერებისთვის: {names}.", en: "On for the managers: {names}." },
  calendarTurnOnAll: { ka: "მენეჯერებისთვის ჩართვა", en: "Turn on for managers" },
  calendarOnlyMe: { ka: "მხოლოდ ჩემთვის", en: "Only for me" },
  calendarSync: { ka: "განახლება", en: "Update now" },
  calendarOff: { ka: "გათიშვა", en: "Disconnect" },
  calendarConfirmAll: {
    ka: "ვადები გამოჩნდება მხოლოდ ამ მენეჯერების კალენდრებში: {names}. ჩავრთოთ?",
    en: "Deadlines will appear only in these managers' calendars: {names}. Turn it on?",
  },
  calendarConfirmMe: {
    ka: "ვადები სხვა მენეჯერების კალენდრებიდან წაიშლება. გავაგრძელოთ?",
    en: "Deadlines will be removed from the other managers' calendars. Continue?",
  },
  calendarConfirmOff: {
    ka: "ვადები მენეჯერების კალენდრებიდან წაიშლება. გავთიშოთ?",
    en: "Deadlines will be removed from the managers' calendars. Disconnect?",
  },
  calendarFailed: { ka: "ვერ შესრულდა. სცადეთ ხელახლა.", en: "That didn't work. Try again." },
  calendarError: { ka: "ბოლო განახლება ვერ დასრულდა: {error}", en: "The last update failed: {error}" },
  calendarAccess: {
    ka: "Google-ზე წვდომა შეწყდა. დააკავშირეთ ხელახლა.",
    en: "Google access has ended. Connect again.",
  },
  calendarLeftovers: {
    ka: "გაითიშა, მაგრამ Google-ზე წვდომა აღარ გვქონდა. ძველი კალენდარი Google-ში ხელით წაშალეთ.",
    en: "Disconnected, but Google access had already ended. Delete the old calendar in Google by hand.",
  },
  calendar_on: { ka: "კალენდარი დაკავშირებულია.", en: "Calendar connected." },
  calendar_failed: { ka: "კალენდარი ვერ დაკავშირდა.", en: "The calendar could not be connected." },
  calendar_account: {
    ka: "აირჩიეთ იგივე ანგარიში, რომლითაც შესული ხართ.",
    en: "Choose the same account you are signed in with.",
  },
  calendar_taken: {
    ka: "უკვე დაკავშირებულია სხვა ანგარიში. ჯერ ის გათიშეთ.",
    en: "Another account is already connected. Disconnect it first.",
  },
  meetingTitle: { ka: "კვირის შეხვედრა", en: "Weekly meeting" },
  meetingWeek: { ka: "კვირის მიმოხილვა", en: "The week" },
  meetingWrap: { ka: "შეჯამება", en: "Wrap-up" },
  meetingBack: { ka: "წინა", en: "Back" },
  meetingAgenda: { ka: "განსახილველი პროექტები", en: "Projects to discuss" },
  meetingNoPm: { ka: "პასუხისმგებლის გარეშე", en: "Nobody responsible" },
  meetingTasksNow: { ka: "ამ კვირაში: {n}", en: "this week: {n}" },
  meetingTimeline: { ka: "პროექტის განრიგი", en: "Project timeline" },
  meetingNoChanges: { ka: "ცვლილებები არ არის.", en: "No changes." },
  meetingNothingNow: { ka: "ამ კვირაში სამუშაო არ არის.", en: "Nothing on this week." },
  meetingNothingNext: { ka: "დაგეგმილი არაფერია.", en: "Nothing planned." },
  meetingAgreed: { ka: "შევთანხმდით", en: "Agreed" },
  meetingLastNote: { ka: "წინა შეხვედრა, {date}", en: "Last meeting, {date}" },
  meetingNotePlaceholder: {
    ka: "რაზე შევთანხმდით? ინახება ავტომატურად.",
    en: "What did we agree? Saves by itself.",
  },
  meetingNotesOff: {
    ka: "ჩანაწერები ვერ ჩაიტვირთა.",
    en: "The notes could not be loaded.",
  },
  meetingChanged: { ka: "შეიცვალა ამ კვირაში", en: "Changed this week" },
  meetingWho: { ka: "ვინ რას აკეთებს ამ კვირაში", en: "Who does what this week" },
  note_saved: { ka: "შენახულია", en: "Saved" },
  note_saving: { ka: "ინახება…", en: "Saving…" },
  note_failed: {
    ka: "ვერ შეინახა. ტექსტი ჯერ მხოლოდ ამ ეკრანზეა.",
    en: "Not saved. The text is only on this screen for now.",
  },
  lastWeek: { ka: "გასული კვირა", en: "Last week" },
  comingUp: { ka: "შემდეგ", en: "Coming up" },
  nextDeliverable: { ka: "შემდეგი ჩასაბარებელი დოკუმენტი", en: "Next deliverable" },
  startsNextWeek: { ka: "იწყება მომდევნო კვირაში", en: "Starts the week after" },
  inDays: { ka: "{n} დღეში", en: "in {n} days" },
  dayOff: { ka: "უქმე დღე", en: "day off" },
  fullScreen: { ka: "სრული ეკრანი", en: "Full screen" },
  historyButton: { ka: "ისტორია", en: "History" },
  historyTitle: { ka: "ცვლილებების ისტორია", en: "Change history" },
  historyEmpty: { ka: "ცვლილებები ჯერ არ არის.", en: "No changes yet." },
  historyFailed: {
    ka: "ისტორიის ჩატვირთვა ვერ მოხერხდა.",
    en: "Could not load the history.",
  },
  historyMore: { ka: "მეტის ჩვენება", en: "Show more" },
  history_add: { ka: "დაემატა", en: "Added" },
  history_change: { ka: "შეიცვალა", en: "Changed" },
  history_delete: { ka: "წაიშალა", en: "Deleted" },
  history_plan: { ka: "დამტკიცდა ახალი ვადები:", en: "New dates accepted:" },
  fieldDescription: { ka: "აღწერა", en: "Description" },
  yes: { ka: "კი", en: "Yes" },
  no: { ka: "არა", en: "No" },

  outboxButton: { ka: "გასაგზავნი ({n})", en: "To send ({n})" },
  outboxTitle: { ka: "გასაგზავნი შეტყობინებები", en: "Emails to send" },
  outboxClose: { ka: "დახურვა", en: "Close" },
  outboxHint: {
    ka: "ახალი დავალებებისა და შეცვლილი თარიღების ელფოსტა მხოლოდ აქედან იგზავნება.",
    en: "Emails about new assignments and changed dates go out only from here.",
  },
  outboxDatesWere: {
    ka: "თარიღები შეიცვალა, იყო: {was}",
    en: "Dates changed, were: {was}",
  },
  outboxEmpty: { ka: "გასაგზავნი არაფერია.", en: "Nothing to send." },
  outboxSend: { ka: "გაგზავნა ({n})", en: "Send ({n})" },
  outboxDontSend: { ka: "არ გაიგზავნოს ({n})", en: "Don't send ({n})" },
  outboxCancelOne: { ka: "გაუქმება: {name}", en: "Cancel email to {name}" },
  outboxMailOff: {
    ka: "ელფოსტა ჯერ არ არის გამართული, ამიტომ გაგზავნა შეუძლებელია.",
    en: "Email is not set up yet, so nothing can be sent.",
  },
  outboxFailed: {
    ka: "ზოგიერთი შეტყობინება ვერ გაიგზავნა. სცადე თავიდან.",
    en: "Some emails could not be sent. Try again.",
  },
} as const;

export type StrKey = keyof typeof STRINGS;

const LANG_KEY = "lang";
const LANG_EVENT = "lang-change";

function subscribe(callback: () => void) {
  window.addEventListener(LANG_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(LANG_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getSnapshot(): Lang {
  const saved = localStorage.getItem(LANG_KEY);
  return saved === "en" ? "en" : "ka";
}

export function useLang() {
  const lang = useSyncExternalStore(subscribe, getSnapshot, () => "ka" as Lang);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(LANG_KEY, l);
    document.documentElement.lang = l;
    window.dispatchEvent(new Event(LANG_EVENT));
  }, []);
  const t = useCallback(
    (key: StrKey, params?: Record<string, string>) => {
      let s: string = STRINGS[key][lang];
      for (const [k, v] of Object.entries(params ?? {})) {
        s = s.replace(`{${k}}`, v);
      }
      return s;
    },
    [lang]
  );
  const locale = lang === "ka" ? "ka-GE" : "en-GB";
  return { lang, setLang, t, locale };
}
