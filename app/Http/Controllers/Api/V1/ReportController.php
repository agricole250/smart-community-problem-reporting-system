<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\ReportStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AssignReportRequest;
use App\Http\Requests\Api\V1\ReopenReportRequest;
use App\Http\Requests\Api\V1\StoreReportImageRequest;
use App\Http\Requests\Api\V1\StoreReportRequest;
use App\Http\Requests\Api\V1\UpdateReportRequest;
use App\Http\Requests\Api\V1\UpdateReportStatusRequest;
use App\Http\Resources\Api\V1\ReportResource;
use App\Http\Responses\ApiResponse;
use App\Models\Category;
use App\Models\Department;
use App\Models\Report;
use App\Models\ReportImage;
use App\Models\StatusHistory;
use App\Models\User;
use App\Services\ReportWorkflow;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly ReportWorkflow $workflow) {}

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Report::class);
        $filters = $request->validate([
            'status' => ['sometimes', 'string', 'in:submitted,under_review,in_progress,resolved,rejected,reopened'],
            'category_id' => ['sometimes', 'integer', 'exists:categories,id'],
            'district' => ['sometimes', 'string', 'max:100'],
            'search' => ['sometimes', 'string', 'max:150'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $this->visibleReports($request->user())
            ->with($this->reportRelations())
            ->latest();

        if (isset($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (isset($filters['category_id'])) {
            $query->where('category_id', $filters['category_id']);
        }

        if (isset($filters['district'])) {
            $query->where('district', $filters['district']);
        }

        if (isset($filters['search'])) {
            $search = $filters['search'];
            $query->where(fn (Builder $reports) => $reports
                ->where('report_code', 'like', "%{$search}%")
                ->orWhere('title', 'like', "%{$search}%"));
        }

        $reports = $query->paginate($filters['per_page'] ?? 15)
            ->through(fn (Report $report) => ReportResource::make($report)->resolve());

        return $this->paginatedResponse($reports, 'Reports retrieved successfully.');
    }

    public function myReports(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Report::class);

        $reports = Report::query()
            ->where('citizen_id', $request->user()->id)
            ->with($this->reportRelations())
            ->latest()
            ->paginate(min(max($request->integer('per_page', 15), 1), 100))
            ->through(fn (Report $report) => ReportResource::make($report)->resolve());

        return $this->paginatedResponse($reports, 'Your reports retrieved successfully.');
    }

    public function departmentReports(Request $request): JsonResponse
    {
        $department = $request->user()->department;
        abort_if($department === null || ! $department->is_active, 403);

        $reports = Report::query()
            ->whereHas('assignments', fn ($assignments) => $assignments
                ->where('department_id', $department->id)
                ->where('assignment_status', 'active'))
            ->with($this->reportRelations())
            ->latest()
            ->paginate(min(max($request->integer('per_page', 15), 1), 100))
            ->through(fn (Report $report) => ReportResource::make($report)->resolve());

        return $this->paginatedResponse($reports, 'Department reports retrieved successfully.');
    }

    public function store(StoreReportRequest $request): JsonResponse
    {
        $this->authorize('create', Report::class);
        $data = $request->validated();
        $image = $data['image'] ?? null;
        unset($data['image']);
        $category = Category::with('department')->findOrFail($data['category_id']);

        if (! $category->is_active || ! $category->department->is_active) {
            throw ValidationException::withMessages([
                'category_id' => ['The selected category or its department is inactive.'],
            ]);
        }

        $report = DB::transaction(function () use ($data, $image, $category, $request) {
            $report = Report::create([
                ...$data,
                'report_code' => $this->newReportCode(),
                'citizen_id' => $request->user()->id,
                'status' => ReportStatus::Submitted->value,
                'priority' => 'normal',
            ]);

            StatusHistory::create([
                'report_id' => $report->id,
                'previous_status' => null,
                'new_status' => ReportStatus::Submitted->value,
                'changed_by' => $request->user()->id,
                'remarks' => 'Report submitted.',
                'changed_at' => now(),
            ]);

            $this->workflow->assign($report, $request->user(), $category->department);

            if ($image !== null) {
                $this->storeImage($report, $request->user(), $image);
            }

            return $report->load($this->reportRelations());
        });

        return $this->successResponse(ReportResource::make($report)->resolve(), 'Report submitted successfully.', 201);
    }

    public function show(Report $report): JsonResponse
    {
        $this->authorize('view', $report);

        return $this->successResponse(
            ReportResource::make($report->load($this->reportRelations()))->resolve(),
            'Report retrieved successfully.'
        );
    }

    public function update(UpdateReportRequest $request, Report $report): JsonResponse
    {
        $this->authorize('update', $report);
        $data = $request->validated();
        $newCategory = isset($data['category_id'])
            ? Category::with('department')->findOrFail($data['category_id'])
            : null;

        DB::transaction(function () use ($report, $data, $newCategory, $request) {
            $report->update($data);

            if ($newCategory !== null) {
                if (! $newCategory->is_active || ! $newCategory->department->is_active) {
                    throw ValidationException::withMessages([
                        'category_id' => ['The selected category or its department is inactive.'],
                    ]);
                }

                $this->workflow->assign($report, $request->user(), $newCategory->department);
            }
        });

        return $this->successResponse(
            ReportResource::make($report->fresh()->load($this->reportRelations()))->resolve(),
            'Report updated successfully.'
        );
    }

    public function destroy(Report $report): JsonResponse
    {
        $this->authorize('delete', $report);
        $report->delete();

        return $this->successResponse(null, 'Report archived successfully.');
    }

    public function assign(AssignReportRequest $request, Report $report): JsonResponse
    {
        $this->authorize('assign', $report);
        $data = $request->validated();
        $department = Department::findOrFail($data['department_id']);
        $actor = $request->user();

        if (! $actor->hasRole('administrator') && $department->id !== $actor->department_id) {
            throw ValidationException::withMessages([
                'department_id' => ['Department managers may only assign reports within their own department.'],
            ]);
        }

        $assignee = isset($data['assigned_to']) ? User::with('role')->findOrFail($data['assigned_to']) : null;

        if ($assignee !== null && (
            $assignee->department_id !== $department->id
            || ! $assignee->hasRole('department_manager', 'department_staff')
        )) {
            throw ValidationException::withMessages([
                'assigned_to' => ['The assignee must be an active manager or staff member of the selected department.'],
            ]);
        }

        $this->workflow->assign($report, $actor, $department, $assignee);

        return $this->successResponse(
            ReportResource::make($report->fresh()->load($this->reportRelations()))->resolve(),
            'Report assigned successfully.'
        );
    }

    public function updateStatus(UpdateReportStatusRequest $request, Report $report): JsonResponse
    {
        $this->authorize('changeStatus', $report);
        $data = $request->validated();
        $updated = $this->workflow->transition(
            $report,
            $request->user(),
            ReportStatus::from($data['status']),
            $data['remarks'] ?? null
        );

        return $this->successResponse(
            ReportResource::make($updated)->resolve(),
            'Report status updated successfully.'
        );
    }

    public function reopen(ReopenReportRequest $request, Report $report): JsonResponse
    {
        $this->authorize('reopen', $report);

        if (! in_array($report->status, [ReportStatus::Resolved->value, ReportStatus::Rejected->value], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only resolved or rejected reports can be reopened.'],
            ]);
        }

        $updated = $this->workflow->transition(
            $report,
            $request->user(),
            ReportStatus::Reopened,
            $request->validated('remarks')
        );

        return $this->successResponse(
            ReportResource::make($updated)->resolve(),
            'Report reopened successfully.'
        );
    }

    public function images(Report $report): JsonResponse
    {
        $this->authorize('view', $report);

        return $this->successResponse(
            ReportResource::make($report->load($this->reportRelations()))->resolve()['images'],
            'Report images retrieved successfully.'
        );
    }

    public function uploadImage(StoreReportImageRequest $request, Report $report): JsonResponse
    {
        $this->authorize('uploadImage', $report);
        $image = $this->storeImage($report, $request->user(), $request->file('image'));

        return $this->successResponse([
            'id' => $image->id,
            'original_name' => $image->original_name,
            'mime_type' => $image->mime_type,
            'file_size' => $image->file_size,
            'download_url' => route('api.v1.reports.images.download', [
                'report' => $report->id,
                'image' => $image->id,
            ]),
        ], 'Report image uploaded successfully.', 201);
    }

    public function downloadImage(Report $report, ReportImage $image): StreamedResponse
    {
        $this->authorize('view', $report);
        abort_unless($image->report_id === $report->id, 404);

        return Storage::disk('local')->download(
            $image->image_path,
            basename($image->original_name),
            [
                'Content-Type' => $image->mime_type,
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }

    public function destroyImage(Report $report, ReportImage $image): JsonResponse
    {
        $this->authorize('deleteImage', $report);
        abort_unless($image->report_id === $report->id, 404);

        DB::transaction(function () use ($image) {
            Storage::disk('local')->delete($image->image_path);
            $image->delete();
        });

        return $this->successResponse(null, 'Report image deleted successfully.');
    }

    private function visibleReports(User $user): Builder
    {
        $query = Report::query();

        if ($user->hasRole('administrator')) {
            return $query;
        }

        if ($user->hasRole('citizen')) {
            return $query->where('citizen_id', $user->id);
        }

        if ($user->department?->is_active) {
            return $query->whereHas('assignments', fn ($assignments) => $assignments
                ->where('department_id', $user->department_id)
                ->where('assignment_status', 'active'));
        }

        return $query->whereRaw('1 = 0');
    }

    private function reportRelations(): array
    {
        return [
            'citizen',
            'category.department',
            'activeAssignment.department',
            'activeAssignment.assignee',
            'assignments.department',
            'assignments.assignee',
            'assignments.assigner',
            'images',
            'statusHistories.changedBy',
        ];
    }

    private function newReportCode(): string
    {
        do {
            $code = 'SCRS-'.now()->format('ymd').'-'.Str::upper(Str::random(6));
        } while (Report::withTrashed()->where('report_code', $code)->exists());

        return $code;
    }

    private function storeImage(Report $report, User $uploader, UploadedFile $file): ReportImage
    {
        $path = $file->store('report-images', 'local');

        if ($path === false) {
            throw new RuntimeException('The report image could not be stored.');
        }

        return $report->images()->create([
            'uploaded_by' => $uploader->id,
            'image_path' => $path,
            'original_name' => Str::limit(basename($file->getClientOriginalName()), 255, ''),
            'mime_type' => $file->getMimeType(),
            'file_size' => $file->getSize(),
        ]);
    }
}
