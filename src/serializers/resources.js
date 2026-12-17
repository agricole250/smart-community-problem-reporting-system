function isoDate(value) {
  return value instanceof Date ? value.toISOString() : value ?? null;
}

function numeric(value) {
  return value === null || value === undefined ? value : Number(value);
}

export function userResource(user) {
  return {
    id: numeric(user.id),
    full_name: user.fullName,
    email: user.email,
    phone: user.phone,
    is_active: user.isActive,
    role: user.role ? {
      id: numeric(user.role.id),
      slug: user.role.slug,
      name: user.role.name,
    } : undefined,
    department: user.department ? {
      id: numeric(user.department.id),
      name: user.department.name,
    } : user.departmentId === null ? null : undefined,
    created_at: isoDate(user.createdAt),
  };
}

export function departmentResource(department) {
  return {
    id: numeric(department.id),
    name: department.name,
    description: department.description,
    email: department.email,
    phone: department.phone,
    is_active: department.isActive,
    ...(department._count ? { categories_count: department._count.categories } : {}),
    created_at: isoDate(department.createdAt),
    updated_at: isoDate(department.updatedAt),
  };
}

export function categoryResource(category) {
  return {
    id: numeric(category.id),
    name: category.name,
    description: category.description,
    is_active: category.isActive,
    department: category.department ? {
      id: numeric(category.department.id),
      name: category.department.name,
    } : undefined,
    created_at: isoDate(category.createdAt),
    updated_at: isoDate(category.updatedAt),
  };
}

export function reportResource(report, req) {
  const activeAssignment = report.assignments?.find((assignment) => assignment.assignmentStatus === 'active');
  const baseUrl = req ? `${req.protocol}://${req.get('host')}` : '';

  return {
    id: numeric(report.id),
    report_code: report.reportCode,
    title: report.title,
    description: report.description,
    location: {
      address: report.location,
      district: report.district,
      sector: report.sector,
      cell: report.cell,
      village: report.village,
      latitude: numeric(report.latitude),
      longitude: numeric(report.longitude),
    },
    status: report.status,
    priority: report.priority,
    citizen: report.citizen ? {
      id: numeric(report.citizen.id),
      full_name: report.citizen.fullName,
    } : undefined,
    category: report.category ? categoryResource(report.category) : undefined,
    active_assignment: report.assignments ? (activeAssignment ? {
      department: {
        id: numeric(activeAssignment.department.id),
        name: activeAssignment.department.name,
      },
      assignee: activeAssignment.assignee ? {
        id: numeric(activeAssignment.assignee.id),
        full_name: activeAssignment.assignee.fullName,
      } : null,
      assigned_at: isoDate(activeAssignment.assignedAt),
    } : null) : undefined,
    assignments: report.assignments?.map((assignment) => ({
      id: numeric(assignment.id),
      department: assignment.department?.name ?? null,
      assignee: assignment.assignee?.fullName ?? null,
      assigned_by: assignment.assigner?.fullName ?? null,
      assigned_at: isoDate(assignment.assignedAt),
      status: assignment.assignmentStatus,
    })),
    images: report.images?.map((image) => ({
      id: numeric(image.id),
      original_name: image.originalName,
      mime_type: image.mimeType,
      file_size: image.fileSize,
      download_url: `${baseUrl}/api/v1/reports/${report.id}/images/${image.id}/download`,
      uploaded_at: isoDate(image.createdAt),
    })),
    status_history: report.statusHistories?.map((history) => ({
      previous_status: history.previousStatus,
      new_status: history.newStatus,
      remarks: history.remarks,
      changed_by: history.actor?.fullName ?? null,
      changed_at: isoDate(history.changedAt),
    })),
    created_at: isoDate(report.createdAt),
    updated_at: isoDate(report.updatedAt),
  };
}

export function notificationResource(notification) {
  return {
    id: numeric(notification.id),
    type: notification.type,
    message: notification.message,
    report_id: numeric(notification.reportId),
    read_at: isoDate(notification.readAt),
    created_at: isoDate(notification.createdAt),
  };
}

export function roleResource(role) {
  return {
    id: numeric(role.id),
    slug: role.slug,
    name: role.name,
    description: role.description,
  };
}
