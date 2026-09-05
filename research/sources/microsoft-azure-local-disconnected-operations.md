Source: https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606
Title: Disconnected operations for Azure Local overview - Azure Local | Microsoft Learn
Fetched: 2026-09-05T09:12:04.777Z

Table of contents Exit editor mode

Ask LearnAsk Learn

Reading modeTable of contents[Read in English](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606)Add to CollectionsAdd to Plans[Edit](https://github.com/MicrosoftDocs/azure-stack-docs/blob/main/azure-local/manage/disconnected-operations-overview.md)

* * *

Copy MarkdownPrint

* * *

Note

Access to this page requires authorization. You can try [signing in](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#) or changing directories.


Access to this page requires authorization. You can try changing directories.


# Disconnected operations for Azure Local

Feedback

Summarize this article for me


Disconnected operations enable you to deploy and manage Azure Local instances to build sovereign private clouds. This article explains how this feature supports compliance, security, and remote deployments.

[Section titled: Overview](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#overview)

## Overview

Disconnected operations for Azure Local enable you to deploy and manage Azure Local instances without a connection to the Azure public cloud. This feature allows you to build, deploy, and manage virtual machines (VMs) and containerized applications by using select Azure Arc-enabled services from a local control plane. You get a familiar Azure portal and Azure Command-Line Interface (CLI) experience.

To run Azure Local with disconnected operations, it's essential to plan for extra capacity for the virtual appliance. The minimum hardware requirements to deploy and operate Azure Local in a disconnected environment are higher because you need to host a local control plane. Proper planning helps ensure smooth operations.

For more information, see technical prerequisites and hardware in the [Eligibility criteria](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#eligibility-criteria) section.

[Section titled: Why use disconnected operations?](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#why-use-disconnected-operations)

## Why use disconnected operations?

Here are some scenarios for running Azure Local with disconnected operations:

- **Sovereign requirements and compliance**: In sectors like government, healthcare, and finance, you have data residency and sovereign requirements that are hard to meet using public sovereign cloud controls. When you run disconnected, data, operations, and control remain within your organization's boundaries.

- **Remote or isolated locations**: In areas with limited network infrastructure, like remote or protected regions, disconnected operations lets you use Azure Arc services and run workloads without relying on internet connectivity. For example, oil rigs and manufacturing sites.

- **Security**: For industries with strict security requirements, disconnected operations help reduce the attack surface by not exposing systems to external networks.


[Section titled: Supported services](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#supported-services)

## Supported services

Disconnected operations for Azure Local support the following services:

Expand table

| Service | Description |
| --- | --- |
| Azure portal | Delivers an Azure portal experience that's similar to Azure Public. |
| Azure Resource Manager (ARM) | Manage and use subscriptions, resource groups, ARM templates, and CLI. |
| Role-based access control (RBAC) | Implement RBAC for subscriptions and resource groups. |
| Managed identity | Use **system-assigned** managed identity for resource types that support managed identity. |
| Arc-enabled servers | Manage VM guests for Azure Local VMs. |
| Azure Local VMs | Set up and manage Windows or Linux VMs by using the disconnected operations feature for Azure Local. |
| Arc-enabled Kubernetes clusters (Preview) | Connect and manage Cloud Native Computing Foundation (CNCF) Kubernetes clusters deployed on Azure Local VMs, enabling unified configuration and management. |
| Azure Kubernetes Service (AKS) enabled by Arc for Azure Local (Preview) | Set up and manage AKS on Azure Local. |
| Azure Local device management | Create and manage Azure Local instances including the ability to add and remove nodes. |
| Azure Container Registry | Create and manage container registries to store and retrieve container images and artifacts. |
| Azure Key Vault | Create and manage key vaults to store and access secrets. |
| Azure Policy | Enforce standards and governance through policies when creating new resources. |

[Section titled: Eligibility criteria](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#eligibility-criteria)

## Eligibility criteria

To be eligible to procure disconnected operations, you must meet the following criteria:

- **Eligible agreement**: You need an eligible agreement with Microsoft. The Microsoft online subscription program (MOSA) isn't eligible. Discuss your agreement options with your account team before you qualify.

- **Support plan**: You must have an active support plan ( [Standard or higher](https://azure.microsoft.com/support/plans/?msockid=093d901b20b065e43189856d213464e3)) with Microsoft or work with a partner with an active support plan.

- **Business needs to operate disconnected**: Disconnected operations are for organizations that can't connect to Azure because of connectivity issues or regulatory restrictions. To be able to procure disconnected operations, you need a valid business need for running and operating in a disconnected environment. For more information, see [Why use disconnected operations?](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#why-use-disconnected-operations)

- **Operational and technical prerequisites**: Your organization must have staff that can deploy and operate disconnected operations or work with a preferred partner to deploy and operate disconnected operations on your behalf. You must identify workloads and application requirements for what you deploy and operate disconnected.

- **Hardware**: Disconnected operations support Premier Solutions for Azure Local. You must bring your own Azure Local hardware and deploy a dedicated management cluster. For supported configurations, see the [Azure Local solutions catalog](https://azurestackhcisolutions.azure.microsoft.com/#/catalog) and [Management cluster hardware requirements](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-control-plane-appliance?view=azloc-2606).


[Section titled: Get started](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#get-started)

## Get started

To get access, work with your account team to understand the terms and agreements of the product. The account team or you can complete this [form](https://aka.ms/az-local-disconnected-operations-prequalify) and wait for approval. You receive a notification of your status (approved, rejected, queued, or need more information) within 10 business days. If you're approved, you receive instructions for how you get access.

[Section titled: Deployment and management flow](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#deployment-and-management-flow)

## Deployment and management flow

Here's the flow to deploy and manage Azure Local with disconnected operations:

[Section titled: Review](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#review)

### Review

Expand table

| Description | Step |
| --- | --- |
| Check known issues with disconnected operations for Azure Local. | [Known issues for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-known-issues?view=azloc-2606) |
| Check the eligibility criteria before you get started. | [Eligibility criteria](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#eligibility-criteria) |

[Section titled: Plan](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#plan)

### Plan

Expand table

| Description | Step |
| --- | --- |
| Configure the required network settings. | [Network requirements for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-network?view=azloc-2606) |
| Understand and configure your identity solution. | [Identity integration for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-identity?view=azloc-2606) |
| Understand and configure security controls. | [Security controls for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-security?view=azloc-2606) |
| Configure PKI and secure the endpoints. | [Public key infrastructure (PKI) integration for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-pki?view=azloc-2606) |
| Understand the dedicated management cluster and plan for hardware procurement. | [Dedicated management cluster for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-control-plane-appliance?view=azloc-2606) |

[Section titled: Deploy](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#deploy)

### Deploy

Expand table

| Description | Step |
| --- | --- |
| Make sure you have the access and permissions you need to set up disconnected operations. | [Acquire disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-acquire?view=azloc-2606) |
| Prepare an Azure Local instance to support disconnected deployments. | [Prepare Azure Local for disconnected deployments](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-prepare?view=azloc-2606) |
| Deploy the management cluster with the disconnected appliance. | [Deploy Azure Local with disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-deploy?view=azloc-2606) |
| Register after management cluster deployment. | [Register disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-registration?view=azloc-2606) |

[Section titled: Manage](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#manage)

### Manage

Expand table

| Description | Step |
| --- | --- |
| Use the CLI to manage Azure Local with disconnected operations. | [Azure CLI for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-cli?view=azloc-2606) |
| Manage Azure Local VMs. | [Azure Local VMs for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-arc-vm?view=azloc-2606) |
| Manage Azure Kubernetes Service enabled by Arc on Azure Local. | [Azure Kubernetes Service enabled by Arc for disconnected operations (preview)](https://learn.microsoft.com/en-us/azure/aks/aksarc/disconnected-operations-aks) |
| Manage Azure Container Registry on Azure Local. | [Azure Container Registry for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-azure-container-registry?view=azloc-2606) |
| Enforce standards with policies when creating new resources. | [Azure Policy for disconnected operations](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-policy?view=azloc-2606) |
| Use the CLI to create an Azure Key Vault. | [Azure Key Vault for disconnected operations](https://learn.microsoft.com/en-us/azure/key-vault/general/quick-create-cli#create-a-key-vault) |
| Monitor infrastructure and workloads running on Azure Local with disconnected operations. | [Monitor disconnected operations for Azure Local](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-monitoring?view=azloc-2606) |

[Section titled: Troubleshoot](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#troubleshoot)

### Troubleshoot

Expand table

| Description | Step |
| --- | --- |
| Collect logs on demand for troubleshooting. | [On-demand log collection](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-on-demand-logs?view=azloc-2606) |
| Use fallback log collection for troubleshooting. | [Fallback log collection](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-fallback?view=azloc-2606) |

[Section titled: Related content](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#related-content)

## Related content

- Learn more about [Azure Local with Disconnected operations](https://techcommunity.microsoft.com/blog/azurearcblog/cloud-infrastructure-for-disconnected-environments-enabled-by-azure-arc/4413561)

This feature is available only in Azure Local 2602 or later.

**Note:** The author created this article with assistance from AI. [Learn more](https://learn.microsoft.com/principles-for-ai-generated-content)

Reading mode disabled

* * *

## Feedback

Was this page helpful?


YesNoNo

Need help with this topic?


Want to try using Ask Learn to clarify or guide you through this topic?


Ask LearnAsk Learn

Suggest a fix?

* * *

## Additional resources

Training

Learning path

[Run high-performance computing (HPC) applications on Azure - Training](https://learn.microsoft.com/en-us/training/paths/run-high-performance-computing-applications-azure/?source=recommendations)

Azure HPC is a purpose-built cloud capability for HPC & AI workload, using leading-edge processors and HPC-class InfiniBand interconnect, to deliver the best application performance, scalability, and value. Azure HPC enables users to unlock innovation, productivity, and business agility, through a highly available range of HPC & AI technologies that can be dynamically allocated as your business and technical needs change. This learning path is a series of modules that help you get started on Azure HPC - you

Certification

[Microsoft Certified: Azure Virtual Desktop Specialty - Certifications](https://learn.microsoft.com/en-us/credentials/certifications/azure-virtual-desktop-specialty/?source=recommendations)

Plan, deliver, manage, and monitor virtual desktop experiences and remote apps on Microsoft Azure for any device.

* * *

- Last updated on 06/23/2026

Ask Learn is an AI assistant that can answer questions, clarify concepts, and define terms using trusted Microsoft documentation.

Please sign in to use Ask Learn.

[Sign in](https://learn.microsoft.com/en-us/azure/azure-local/manage/disconnected-operations-overview?view=azloc-2606#)